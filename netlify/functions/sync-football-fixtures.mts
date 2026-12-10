import { createClient } from '@supabase/supabase-js';

const SEASON_FOLDER = (year: number) => `${year}-${String(year + 1).slice(-2)}`;
const LEAGUES = [
  { code: 'en.1', name: 'Premier League', timeZone: 'Europe/London', order: 1 },
  { code: 'es.1', name: 'La Liga', timeZone: 'Europe/Madrid', order: 2 },
  { code: 'it.1', name: 'Serie A', timeZone: 'Europe/Rome', order: 3 },
  { code: 'de.1', name: 'Bundesliga', timeZone: 'Europe/Berlin', order: 4 },
  { code: 'fr.1', name: 'Ligue 1', timeZone: 'Europe/Paris', order: 5 },
] as const;

type OpenFootballMatch = {
  date?: string;
  time?: string;
  team1?: string;
  team2?: string;
  round?: string;
  score?: { ft?: number[]; ht?: number[] } | number[];
};

function slugPart(value: string) {
  return value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function kickoffToUtc(date: string, time: string | undefined, timeZone: string) {
  if (!time || !/^\d{2}:\d{2}$/.test(time)) {
    return new Date(`${date}T12:00:00.000Z`).toISOString();
  }
  const naiveUtc = new Date(`${date}T${time}:00.000Z`);
  const offsetLabel = new Intl.DateTimeFormat('en-US', {
    timeZone,
    timeZoneName: 'shortOffset',
  }).formatToParts(naiveUtc).find((part) => part.type === 'timeZoneName')?.value || 'GMT';
  const match = offsetLabel.match(/^GMT([+-])(\d{1,2})(?::(\d{2}))?$/);
  if (!match) return naiveUtc.toISOString();
  const sign = match[1] === '-' ? -1 : 1;
  const offsetMinutes = sign * (Number(match[2]) * 60 + Number(match[3] || 0));
  return new Date(naiveUtc.getTime() - offsetMinutes * 60 * 1000).toISOString();
}

function formatWAT(kickoffAt: string, hasTime: boolean) {
  const options: Intl.DateTimeFormatOptions = hasTime
    ? { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Africa/Lagos' }
    : { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos' };
  const value = new Intl.DateTimeFormat('en-GB', options).format(new Date(kickoffAt));
  return hasTime ? `${value} WAT` : `${value} · time TBC`;
}

async function fetchLeagueFixtures(
  league: typeof LEAGUES[number],
  seasonFolder: string,
  seasonStart: number,
  now: string,
) {
  const url = `https://raw.githubusercontent.com/openfootball/football.json/master/${seasonFolder}/${league.code}.json`;
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) throw new Error(`${league.name}: source returned HTTP ${response.status}`);
  const payload = await response.json() as { matches?: OpenFootballMatch[] };
  if (!Array.isArray(payload.matches) || payload.matches.length === 0) {
    throw new Error(`${league.name}: source file contained no matches`);
  }

  return payload.matches.flatMap((match, index) => {
    if (!match.date || !/^\d{4}-\d{2}-\d{2}$/.test(match.date) || !match.team1 || !match.team2) return [];
    const kickoffAt = kickoffToUtc(match.date, match.time, league.timeZone);
    const fullTimeScore = Array.isArray(match.score) ? match.score : match.score?.ft;
    const fullTime = Array.isArray(fullTimeScore)
      && Number.isInteger(fullTimeScore[0]) && Number.isInteger(fullTimeScore[1])
      ? fullTimeScore : null;
    const sourceFixtureId = `openfootball:${seasonStart}:${league.code}:${slugPart(match.team1)}:${slugPart(match.team2)}`;
    return [{
      source_fixture_id: sourceFixtureId,
      competition: league.name,
      home_team: match.team1,
      away_team: match.team2,
      kickoff_at: kickoffAt,
      kickoff_display: formatWAT(kickoffAt, Boolean(match.time)),
      home_score: fullTime ? fullTime[0] : null,
      away_score: fullTime ? fullTime[1] : null,
      status: fullTime ? 'finished' : 'upcoming',
      sort_order: league.order * 10000 + index,
      updated_at: now,
    }];
  });
}

export const config = {
  // The upstream JSON mirror refreshes daily at 05:00 UTC.
  schedule: '15 6 * * *',
};

export default async function syncFootballFixtures() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Football fixture sync is not configured: missing Supabase credentials.');
    return new Response('Football fixture sync is not configured.', { status: 500 });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const nowDate = new Date();
  const seasonStart = nowDate.getUTCMonth() >= 6 ? nowDate.getUTCFullYear() : nowDate.getUTCFullYear() - 1;
  const seasonFolder = SEASON_FOLDER(seasonStart);
  const now = nowDate.toISOString();
  const results = await Promise.allSettled(
    LEAGUES.map(async (league) => ({
      league,
      rows: await fetchLeagueFixtures(league, seasonFolder, seasonStart, now),
    })),
  );

  let synced = 0;
  const failures: string[] = [];
  for (const result of results) {
    if (result.status === 'rejected') {
      failures.push(result.reason instanceof Error ? result.reason.message : 'Unknown source error');
      continue;
    }
    const { league, rows } = result.value;
    try {
      for (let offset = 0; offset < rows.length; offset += 400) {
        const batch = rows.slice(offset, offset + 400);
        const { error } = await supabase.from('fixtures')
          .upsert(batch, { onConflict: 'source_fixture_id' });
        if (error) throw new Error(error.message);
      }
      synced += rows.length;
      console.log(`Synced ${rows.length} ${league.name} fixtures from OpenFootball.`);
    } catch (error) {
      failures.push(`${league.name}: ${error instanceof Error ? error.message : 'database write failed'}`);
    }
  }

  const responseBody = {
    source: 'OpenFootball (CC0)',
    season: seasonFolder,
    synced_fixtures: synced,
    failed_competitions: failures,
    updated_at: now,
    live_scores: false,
  };
  if (synced === 0 || failures.length > 0) {
    console.error('Football fixture sync completed with issues:', responseBody);
    return Response.json(responseBody, { status: synced === 0 ? 502 : 207 });
  }
  console.log('Football fixture sync completed:', responseBody);
  return Response.json(responseBody);
}
