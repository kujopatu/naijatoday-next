'use client';

import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { AdminPostRow, ModRequest, ForumReport } from '@/lib/admin';
import { ForumThread } from '@/lib/forum';
import { postPath } from '@/lib/posts';
import { CATEGORIES, G } from '@/lib/theme';
import { useAuth } from './AuthProvider';
import { useToast } from './ToastProvider';
import { useTheme } from './ThemeProvider';
import BreakingNewsManager from './admin/BreakingNewsManager';
import JobsScholarshipsManager from './admin/JobsScholarshipsManager';
import ForumManager from './admin/ForumManager';
import TrendManagerPanel from './admin/TrendManagerPanel';
import DataPlansManagerPanel from './admin/DataPlansManagerPanel';
import FuelPriceManagerPanel from './admin/FuelPriceManagerPanel';
import SocialLinksManagerPanel from './admin/SocialLinksManagerPanel';
import ProductsResourcesHub from './admin/ProductsResourcesHub';
import FixturesManagerPanel from './admin/FixturesManagerPanel';
import PollAnalyticsPanel from './admin/PollAnalyticsPanel';
import UserManagementPanel from './admin/UserManagementPanel';
import EditorialTeamPanel from './admin/EditorialTeamPanel';
import AuthorProfilesPanel from './admin/AuthorProfilesPanel';
import AdminDiagnostic from './admin/AdminDiagnostic';
import AdminToolsHub from './admin/AdminToolsHub';
import NewsroomAnalytics from './admin/NewsroomAnalytics';
import AdminNavigation from './admin/AdminNavigation';
import RichTextEditor from './admin/RichTextEditor';
import SitemapPanel from './admin/SitemapPanel';
import AINewsroomMonitor from './admin/AINewsroomMonitor';
import StorySubmissionsPanel from './admin/StorySubmissionsPanel';
import EditorialWorkflowDashboard from './admin/EditorialWorkflowDashboard';
import EditorialAssignmentPanel from './admin/EditorialAssignmentPanel';

const CLOUDINARY_CLOUD = 'dywtb9ky3';
const CLOUDINARY_PRESET = 'naijatorday_upload';
const EMOJIS = ['📰', '🎭', '🎵', '⭐', '🏛️', '💼', '💻', '⚽', '📚', '💰', '🎓', '❤️', '🌟', '💕', '✝️', '🔥', '💬', '🎤', '🏅', '📡', '🌍'];

type ArticleForm = {
  title: string;
  excerpt: string;
  content: string;
  category: string;
  image: string;
  author: string;
  read_time: string;
  breaking: boolean;
  hot: boolean;
  featured: boolean;
  sponsored: boolean;
  tags: string;
  pollQuestion: string;
  pollOptions: string[];
};

const emptyForm: ArticleForm = {
  title: '',
  excerpt: '',
  content: '',
  category: 'Entertainment',
  image: '📰',
  author: 'NaijaToday Desk',
  read_time: '3 min',
  breaking: false,
  hot: false,
  featured: false,
  sponsored: false,
  tags: '',
  pollQuestion: '',
  pollOptions: ['', ''],
};

const ADMIN_MENU_GROUPS: { label: string; items: [string, string][] }[] = [
  { label: 'Dashboard', items: [['command-centre', '⚡ Command Centre'], ['overview', '📊 Site Analytics']] },
  { label: 'Articles & Publishing', items: [['editorial-workflow', '🗂️ Editorial Workflow'], ['assignments', '📝 Assignments & Approval'], ['new', '✍️ Write New Article'], ['manage', '📋 Manage Articles'], ['editorial-insights', '📝 Editorial Insights'], ['story-tips', '📨 Reader News Tips'], ['breaking', '🔴 Breaking News'], ['ai-newsroom', '🤖 AI Newsroom Monitor'], ['publishing-monitor', '📣 Publishing Operations']] },
  { label: 'Community & Users', items: [['forum', '💬 Forum Manager'], ['reports', '🚩 Reports'], ['moderators', '🛡️ Moderators'], ['users', '👥 User Management'], ['team', '🧑‍💻 Editorial Team'], ['authors', '✍️ Author Profiles']] },
  { label: 'Content & Engagement', items: [['trends', '🔥 Trend Manager'], ['social', '🔗 Social Links'], ['polls', '🗳️ Poll Analytics'], ['products', '🛍️ Products / Resources']] },
  { label: 'Services & Updates', items: [['jobs', '💼 Jobs & Scholarships'], ['fuel', '⛽ Fuel Prices'], ['dataplans', '📱 Data Plans'], ['fixtures', '⚽ Fixtures & Scores']] },
  { label: 'Website Tools', items: [['activity-centre', '🔔 Activity Centre'], ['sitemap', '🗺️ Sitemap'], ['tools', '🛠️ Admin Tools']] },
];

// Tabs with a real implementation below. Everything else in TABS renders
// a plain "coming soon" placeholder — kept visible so the panel's shape
// matches the original, but honest about what's actually built.
const BUILT_TABS = new Set(['command-centre', 'overview', 'activity-centre', 'publishing-monitor', 'new', 'manage', 'editorial-insights', 'story-tips', 'editorial-workflow', 'assignments', 'ai-newsroom', 'moderators', 'reports', 'breaking', 'jobs', 'forum', 'trends', 'dataplans', 'fuel', 'social', 'products', 'fixtures', 'polls', 'users', 'team', 'authors', 'tools', 'sitemap']);

export default function AdminPanel() {
  const { userEmail, isAdmin, isEditor, isWriter, isModerator, canModerate } = useAuth();
  const { showToast } = useToast();
  const { darkMode, card, border, text, muted } = useTheme();

  const [activeSection, setActiveSection] = useState(isAdmin ? 'command-centre' : isModerator ? 'forum' : isEditor ? 'editorial-workflow' : 'new');
  const sectionTopRef = useRef<HTMLElement>(null);
  const previousSectionRef = useRef(activeSection);
  const [adminNavCollapsed, setAdminNavCollapsed] = useState(false);
  const [workspacePreferencesReady, setWorkspacePreferencesReady] = useState(false);
  const visibleMenuGroups = isAdmin ? ADMIN_MENU_GROUPS : isModerator
    ? ADMIN_MENU_GROUPS.filter((group) => group.label === 'Community & Users').map((group) => ({ ...group, items: group.items.filter(([key]) => key === 'forum' || key === 'reports') }))
    : ADMIN_MENU_GROUPS.filter((group) => group.label === 'Articles & Publishing').map((group) => ({
        ...group,
        items: group.items.filter(([key]) => key === 'new' || key === 'manage' || (isEditor && (key === 'story-tips' || key === 'editorial-workflow' || key === 'assignments')) || (isWriter && key === 'assignments')),
      }));

  // Restore the last authorised workspace section and sidebar preference on this browser.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('naijatoday-admin-workspace-v1');
      if (saved) {
        const preferences = JSON.parse(saved) as { activeSection?: unknown; navCollapsed?: unknown };
        const allowedSections = new Set(visibleMenuGroups.flatMap((group) => group.items.map(([key]) => key)));
        if (typeof preferences.activeSection === 'string' && allowedSections.has(preferences.activeSection)) {
          setActiveSection(preferences.activeSection);
        }
        if (typeof preferences.navCollapsed === 'boolean') {
          setAdminNavCollapsed(preferences.navCollapsed);
        }
      }
    } catch {
      // Keep the default workspace if browser storage is unavailable or invalid.
    }
    setWorkspacePreferencesReady(true);
    // Restore once for the signed-in role; inaccessible sections are ignored.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, isModerator, isEditor, isWriter]);

  useEffect(() => {
    if (!workspacePreferencesReady) return;
    try {
      window.localStorage.setItem('naijatoday-admin-workspace-v1', JSON.stringify({
        activeSection,
        navCollapsed: adminNavCollapsed,
      }));
    } catch {
      // Navigation continues normally if browser storage is unavailable.
    }
  }, [activeSection, adminNavCollapsed, workspacePreferencesReady]);

  // Scroll the content pane into view whenever a workspace destination changes.
  // This covers sidebar links, quick actions, dashboard cards and workflow shortcuts.
  useEffect(() => {
    if (previousSectionRef.current === activeSection) return;
    previousSectionRef.current = activeSection;
    const frame = window.requestAnimationFrame(() => {
      sectionTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeSection]);
  const [pendingCount, setPendingCount] = useState(0);
  const pendingCountLoadedAtRef = useRef(0);
  type ActivityEntry = { id: string | number; action: string; detail: string | null; admin_email: string | null; created_at: string };
  type ActivityStats = { draftArticles: number; readerTips: number; forumQueue: number; reports: number; facebookFailed: number; aiFailed: number; aiReview: number; scheduledArticles: number; facebookPending: number; facebookProcessing: number; facebookPublished: number };
  type PublishingEntry = { id: string; content_type: string; content_id: string; title: string; status: string; attempts: number; created_at: string; last_attempt_at: string | null; published_at: string | null; last_error: string | null; facebook_post_id: string | null };
  type FacebookQueueEntry = { id: string; content_type: string; content_id: string; title: string; status: 'pending' | 'processing' | 'published' | 'failed'; attempts: number; created_at: string; last_attempt_at: string | null; published_at: string | null; last_error: string | null; facebook_post_id: string | null; content_available: boolean; content_status: string | null };
  type ScheduledEntry = { id: string; title: string; category: string; scheduled_at: string | null };
  const [activityEntries, setActivityEntries] = useState<ActivityEntry[]>([]);
  const [publishingEntries, setPublishingEntries] = useState<PublishingEntry[]>([]);
  const [facebookQueueEntries, setFacebookQueueEntries] = useState<FacebookQueueEntry[]>([]);
  const [facebookQueueLoading, setFacebookQueueLoading] = useState(false);
  const [facebookQueueError, setFacebookQueueError] = useState('');
  const [facebookQueueStatus, setFacebookQueueStatus] = useState<'all' | 'pending' | 'processing' | 'failed' | 'published'>('all');
  const [facebookQueueSearch, setFacebookQueueSearch] = useState('');
  const [retryingFacebookId, setRetryingFacebookId] = useState<string | null>(null);
  const [scheduledEntries, setScheduledEntries] = useState<ScheduledEntry[]>([]);
  const [activityStats, setActivityStats] = useState<ActivityStats>({ draftArticles: 0, readerTips: 0, forumQueue: 0, reports: 0, facebookFailed: 0, aiFailed: 0, aiReview: 0, scheduledArticles: 0, facebookPending: 0, facebookProcessing: 0, facebookPublished: 0 });
  const [activityLoading, setActivityLoading] = useState(false);
  const activityRequestInFlight = useRef(false);
  const activityLoadedAtRef = useRef(0);
  const [activityError, setActivityError] = useState('');
  // Count of forum threads waiting for approval (shown on the Queue tab).
  useEffect(() => {
    // The pending queue count is only needed while the Forum section is open.
    if (activeSection !== 'forum') return;
    // Keep the navigation badge fresh without repeating the count query on
    // every quick switch back to the Forum workspace.
    if (pendingCountLoadedAtRef.current && Date.now() - pendingCountLoadedAtRef.current < 60_000) return;
    supabase.from('forum_threads').select('id', { count: 'exact', head: true }).eq('status', 'pending')
      .then(({ count, error }) => {
        if (!error) {
          setPendingCount(count ?? 0);
          pendingCountLoadedAtRef.current = Date.now();
        }
      });
  }, [activeSection]);

  // Articles
  const [posts, setPosts] = useState<AdminPostRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedPosts, setSelectedPosts] = useState<string[]>([]);
  const [articleStatusFilter, setArticleStatusFilter] = useState<'all' | 'published' | 'unpublished' | 'featured' | 'breaking'>('all');
  const [articleCategoryFilter, setArticleCategoryFilter] = useState('all');
  const [articleSort, setArticleSort] = useState<'newest' | 'oldest' | 'most-viewed' | 'title'>('newest');
  const [articleSearch, setArticleSearch] = useState('');
  const [shortArticleQueue, setShortArticleQueue] = useState<{ id: string; title: string; category: string | null; word_count: number; published_at: string | null }[]>([]);
  const [shortArticleQueueLoading, setShortArticleQueueLoading] = useState(false);
  const [shortArticleQueueError, setShortArticleQueueError] = useState('');
  const shortArticleQueueLoadedAtRef = useRef(0);
  const [facebookGroupDraft, setFacebookGroupDraft] = useState<{ title: string; text: string } | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [subscriberCount, setSubscriberCount] = useState<number | null>(null);
  const [commentTotal, setCommentTotal] = useState<number>(0);
  const commentTotalLoadedAtRef = useRef(0);
  const postsLoadedAtRef = useRef(0);
  const subscriberCountLoadedAtRef = useRef(0);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState<ArticleForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [generatingArticleImage, setGeneratingArticleImage] = useState(false);
  const [articleImagePrompt, setArticleImagePrompt] = useState('');
  const imgInputRef = useRef<HTMLInputElement>(null);
  const editorDraftStorageKey = userEmail ? `naijatoday-article-editor-draft:${userEmail.toLowerCase()}` : null;
  const [editorDraftReady, setEditorDraftReady] = useState(false);
  const [draftRecovery, setDraftRecovery] = useState<{ form: ArticleForm; editId: string | null; savedAt: string } | null>(null);

  // Keep unfinished editor work in this browser so an interrupted session can be recovered.
  useEffect(() => {
    setEditorDraftReady(false);
    setDraftRecovery(null);
    if (!editorDraftStorageKey) {
      setEditorDraftReady(true);
      return;
    }
    try {
      const raw = window.localStorage.getItem(editorDraftStorageKey);
      if (raw) {
        const saved = JSON.parse(raw) as { form?: ArticleForm; editId?: string | null; savedAt?: string };
        if (saved.form && typeof saved.form.title === 'string' && typeof saved.form.content === 'string') {
          const recoveredForm = {
            ...emptyForm,
            ...saved.form,
            pollOptions: Array.isArray(saved.form.pollOptions) ? saved.form.pollOptions : ['', ''],
          };
          const recoveredEditId = typeof saved.editId === 'string' ? saved.editId : null;
          setForm(recoveredForm);
          setEditId(recoveredEditId);
          setDraftRecovery({
            form: recoveredForm,
            editId: recoveredEditId,
            savedAt: typeof saved.savedAt === 'string' ? saved.savedAt : '',
          });
        }
      }
    } catch {
      try { window.localStorage.removeItem(editorDraftStorageKey); } catch {}
    }
    setEditorDraftReady(true);
  }, [editorDraftStorageKey]);

  useEffect(() => {
    if (!editorDraftReady || !editorDraftStorageKey) return;
    try {
      const isUntouched = !editId && JSON.stringify(form) === JSON.stringify(emptyForm);
      if (isUntouched) {
        window.localStorage.removeItem(editorDraftStorageKey);
      } else {
        window.localStorage.setItem(editorDraftStorageKey, JSON.stringify({
          form,
          editId,
          savedAt: new Date().toISOString(),
        }));
      }
    } catch {
      // The editor remains usable if browser storage is unavailable or full.
    }
  }, [form, editId, editorDraftReady, editorDraftStorageKey]);

  // Moderators
  const [moderators, setModerators] = useState<string[]>([]);
  const [modRequests, setModRequests] = useState<ModRequest[]>([]);
  const [addEmail, setAddEmail] = useState('');

  // Reports
  const [reports, setReports] = useState<ForumReport[]>([]);
  const [loadingReports, setLoadingReports] = useState(true);
  const [forumThreads, setForumThreads] = useState<ForumThread[]>([]);
  const [reportSearch, setReportSearch] = useState('');

  const inp: React.CSSProperties = {
    width: '100%',
    padding: '10px 14px',
    borderRadius: 8,
    border: `1px solid ${border}`,
    background: darkMode ? '#111520' : '#f5f7fa',
    color: text,
    fontSize: 14,
    marginBottom: 12,
    outline: 'none',
    boxSizing: 'border-box',
    fontFamily: 'Georgia,serif',
  };
  const statCard: React.CSSProperties = { background: card, border: `1px solid ${border}`, borderRadius: 10, padding: 16, textAlign: 'center' };
  const articlePlainText = form.content
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#?\w+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const articleWordCount = articlePlainText ? articlePlainText.split(' ').length : 0;
  const formTagsForLinks = new Set(form.tags.split(',').map((tag) => tag.trim().toLowerCase()).filter(Boolean));
  const internalLinkSuggestions = posts
    .filter((post) => post.id !== editId && post.published !== false)
    .map((post) => ({
      post,
      score: (post.tags ?? []).filter((tag) => formTagsForLinks.has(String(tag).toLowerCase())).length * 10
        + (post.category?.toLowerCase() === form.category?.toLowerCase() ? 6 : 0),
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || new Date(b.post.created_at).getTime() - new Date(a.post.created_at).getTime())
    .slice(0, 4)
    .map((item) => item.post);

  const publishChecks = [
    { label: 'Headline added', detail: form.title.trim() ? `${form.title.trim().length} characters` : 'Add an article headline', ok: Boolean(form.title.trim()) },
    { label: 'Homepage summary added', detail: form.excerpt.trim() ? `${form.excerpt.trim().length} characters` : 'Add a short summary', ok: Boolean(form.excerpt.trim()) },
    { label: 'Article content added', detail: `${articleWordCount.toLocaleString()} words`, ok: articleWordCount >= 300, advisory: articleWordCount > 0 && articleWordCount < 300 },
    { label: 'Featured image selected', detail: /^https?:\/\//i.test(form.image) ? 'Image URL attached' : 'Using the default icon — consider adding an image', ok: /^https?:\/\//i.test(form.image), advisory: true },
    { label: 'Category selected', detail: form.category || 'Choose a category', ok: Boolean(form.category) },
  ];

  // ---------- Articles ----------

  const loadVisibleCommentTotal = async () => {
    if (commentTotalLoadedAtRef.current && Date.now() - commentTotalLoadedAtRef.current < 300_000) return;
    const { count, error } = await supabase.from('comments')
      .select('id', { count: 'exact', head: true })
      .eq('is_hidden', false);
    if (!error) {
      setCommentTotal(count ?? 0);
      commentTotalLoadedAtRef.current = Date.now();
    } else {
      console.error('Could not load visible comment total:', error.message);
    }
  };

  const loadPosts = async (includeOverviewCounts = activeSection === 'overview', useCache = false) => {
    if (useCache && posts.length > 0 && Date.now() - postsLoadedAtRef.current < 60_000) {
      if (includeOverviewCounts) await loadVisibleCommentTotal();
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('posts')
        .select(
          'id,title,excerpt,category,image,author,read_time,breaking,hot,featured,sponsored,tags,views,upvotes,comments,published,created_at,updated_at'
        )
        .order('created_at', { ascending: false })
        .limit(300);
      if (!error && data) {
        setPosts(data as AdminPostRow[]);
        postsLoadedAtRef.current = Date.now();
        if (includeOverviewCounts) await loadVisibleCommentTotal();
      }
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  const loadSubscriberCount = async (useCache = false) => {
    if (useCache && subscriberCount !== null && Date.now() - subscriberCountLoadedAtRef.current < 600_000) return;
    try {
      const { count, error } = await supabase.from('subscribers').select('*', { count: 'exact', head: true });
      if (!error) { setSubscriberCount(count); subscriberCountLoadedAtRef.current = Date.now(); }
    } catch {}
  };

  useEffect(() => {
    // Load the article list where it is needed, including for contextual
    // internal-link suggestions when an editor opens a new article directly.
    if (activeSection === 'overview' || activeSection === 'manage' || (activeSection === 'new' && !isWriter)) {
      loadPosts(activeSection === 'overview', true);
    }
    if (isAdmin && activeSection === 'overview') loadSubscriberCount(true);
    if (activeSection === 'moderators') loadModerators();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSection, isAdmin, isWriter]);

  useEffect(() => {
    if ((activeSection !== 'manage' && activeSection !== 'editorial-insights') || !isAdmin) return;
    if (shortArticleQueueLoadedAtRef.current && Date.now() - shortArticleQueueLoadedAtRef.current < 300_000) return;
    let active = true;
    setShortArticleQueueLoading(true);
    setShortArticleQueueError('');
    const loadShortArticleQueue = async () => {
      try {
        const { data, error } = await supabase.rpc('admin_short_article_review_queue', { p_limit: 50 });
        if (!active) return;
        if (error) {
          setShortArticleQueueError(error.message || 'Could not load the short-article review queue.');
          return;
        }
        setShortArticleQueue(Array.isArray(data) ? data : []);
        shortArticleQueueLoadedAtRef.current = Date.now();
      } catch (error: unknown) {
        if (active) {
          setShortArticleQueueError(error instanceof Error ? error.message : 'Could not load the short-article review queue.');
        }
      } finally {
        if (active) setShortArticleQueueLoading(false);
      }
    };
    void loadShortArticleQueue();
    return () => { active = false; };
  }, [activeSection, isAdmin]);

  const loadActivityCentre = async () => {
    // The workspace and Activity Centre effects can overlap during initial restore.
    // Reuse the in-flight request and recently loaded data instead of repeating
    // the Activity Centre's multi-table admin-stat queries during navigation.
    if (activityRequestInFlight.current) return;
    if (activityLoadedAtRef.current && Date.now() - activityLoadedAtRef.current < 60_000) return;
    activityRequestInFlight.current = true;
    setActivityLoading(true);
    setActivityError('');
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (sessionError || !accessToken) throw new Error('Your admin session has expired. Please sign in again.');
      const response = await fetch('/api/admin/activity-log', {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to load admin activity.');
      setActivityEntries(Array.isArray(result.entries) ? result.entries : []);
      setPublishingEntries(Array.isArray(result.publishingRecent) ? result.publishingRecent : []);
      setScheduledEntries(Array.isArray(result.scheduledItems) ? result.scheduledItems : []);
      if (result.stats) setActivityStats(result.stats as ActivityStats);
      activityLoadedAtRef.current = Date.now();
    } catch (error) {
      setActivityError(error instanceof Error ? error.message : 'Unable to load admin activity.');
    } finally {
      activityRequestInFlight.current = false;
      setActivityLoading(false);
    }
  };

  const loadFacebookQueue = async () => {
    setFacebookQueueLoading(true);
    setFacebookQueueError('');
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (sessionError || !accessToken) throw new Error('Your admin session has expired. Please sign in again.');
      const response = await fetch('/api/admin/facebook-queue', {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to load Facebook publishing queue.');
      setFacebookQueueEntries(Array.isArray(result.entries) ? result.entries : []);
    } catch (error) {
      setFacebookQueueError(error instanceof Error ? error.message : 'Unable to load Facebook publishing queue.');
    } finally {
      setFacebookQueueLoading(false);
    }
  };

  const retryFacebookQueueItem = async (entry: FacebookQueueEntry) => {
    if (entry.status !== 'failed' || !entry.content_available || entry.facebook_post_id) return;
    const approved = window.confirm(`Return this one item to the Facebook waiting queue? Review the headline and last error first:\n\n${entry.title}\n\nIt will not publish immediately; the scheduled publisher will process one item under its existing spacing rules.`);
    if (!approved) return;
    setRetryingFacebookId(entry.id);
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (sessionError || !accessToken) throw new Error('Your admin session has expired. Please sign in again.');
      const response = await fetch('/api/admin/facebook-queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ id: entry.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to requeue this Facebook post.');
      showToast('One Facebook post has been returned to the waiting queue.');
      await Promise.all([loadFacebookQueue(), loadActivityCentre()]);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to requeue this Facebook post.');
    } finally {
      setRetryingFacebookId(null);
    }
  };

  useEffect(() => {
    if (isAdmin && activeSection === 'publishing-monitor') loadFacebookQueue();
    // Load the full queue only while Publishing Operations is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSection, isAdmin]);

  useEffect(() => {
    if (isAdmin) loadActivityCentre();
    // Fetch once when the admin workspace opens so navigation badges are populated.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin && activeSection === 'activity-centre') loadActivityCentre();
    // Refresh when the Activity Centre is opened; no background polling.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSection, isAdmin]);

  const logActivity = async (action: string, detail: string) => {
    try {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) return;
      await fetch('/api/admin/activity-log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ action, detail }),
      });
    } catch {
      /* Activity logging is best-effort and must not interrupt editorial work. */
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const compressed: Blob = await new Promise((resolve, reject) => {
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.onload = () => {
          URL.revokeObjectURL(url);
          const MAX = 1200;
          let { width, height } = img;
          if (width > MAX) {
            height = Math.round((height * MAX) / width);
            width = MAX;
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          canvas.getContext('2d')?.drawImage(img, 0, 0, width, height);
          canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Canvas empty'))), 'image/jpeg', 0.8);
        };
        img.onerror = reject;
        img.src = url;
      });
      const formData = new FormData();
      formData.append('file', compressed, 'article.jpg');
      formData.append('upload_preset', CLOUDINARY_PRESET);
      formData.append('folder', 'naijatorday/articles');
      const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD}/image/upload`, { method: 'POST', body: formData });
      const data = await res.json();
      if (data.secure_url) {
        setForm((f) => ({ ...f, image: data.secure_url }));
        showToast('Image uploaded to Cloudinary! 🎉');
      } else {
        showToast('Cloudinary upload preset needed — see setup instructions or paste URL manually.');
        console.error('Cloudinary error:', data);
      }
    } catch (err) {
      showToast('Upload error: ' + (err instanceof Error ? err.message : 'Connection error'));
    }
    setUploadingImage(false);
    e.target.value = '';
  };

  const handleGenerateManualArticleImage = async () => {
    if (!form.title.trim() && !articleImagePrompt.trim()) {
      showToast('Enter an article title or describe the image you want.');
      return;
    }
    setGeneratingArticleImage(true);
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (sessionError || !accessToken) throw new Error('Your admin session has expired. Please sign in again.');

      const response = await fetch('/.netlify/functions/generate-manual-article-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          title: form.title,
          excerpt: form.excerpt,
          content: form.content,
          category: form.category,
          custom_prompt: articleImagePrompt,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.image_url) throw new Error(result.error || 'Image generation failed.');
      setForm((current) => ({ ...current, image: result.image_url }));
      showToast('Editorial image generated and added to your article! 🎉');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Image generation failed.');
    } finally {
      setGeneratingArticleImage(false);
    }
  };

  const handleSave = async (publish = true) => {
    if (!form.title || !form.excerpt || !form.content) {
      showToast('Please fill in title, excerpt and content');
      return;
    }
    setSaving(true);
    const tagsArray = form.tags.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean);
    const { pollQuestion, pollOptions, ...rest } = form;
    const { data: currentUser } = await supabase.auth.getUser();
    const payload = { ...rest, tags: tagsArray, published: isWriter ? false : publish, ...(editId ? {} : { created_by: currentUser.user?.id ?? null }), ...(isWriter ? { workflow_status: 'draft' } : {}) };
    const validPollOptions = pollOptions.map((o) => o.trim()).filter(Boolean);

    try {
      let postId: string | null = editId;
      if (editId) {
        const { error } = await supabase.from('posts').update({ ...payload, updated_at: new Date().toISOString() }).eq('id', editId);
        if (error) {
          showToast('Error: ' + error.message);
          setSaving(false);
          return;
        }
      } else {
        const { data, error } = await supabase
          .from('posts')
          .insert([{ ...payload, views: 0, upvotes: 0, comments: 0, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }])
          .select();
        if (error) {
          showToast('Error: ' + error.message);
          setSaving(false);
          return;
        }
        postId = data?.[0]?.id ?? null;
      }

      if (!isWriter && publish) {
        // Refresh the shared homepage statistics cache immediately after a published article is saved.
        try {
          const { data: { session } } = await supabase.auth.getSession();
          if (session?.access_token) {
            const refreshResponse = await fetch('/api/admin/facebook-queue', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer ' + session.access_token,
              },
              body: JSON.stringify({ action: 'refresh_site_stats' }),
            });
            if (!refreshResponse.ok) {
              console.warn('Homepage statistics cache refresh was not confirmed:', await refreshResponse.text());
            }
          }
        } catch (refreshError) {
          console.warn('Homepage statistics cache refresh failed:', refreshError);
        }
      }

      if (postId) {
        if (pollQuestion.trim() && validPollOptions.length >= 2) {
          const { data: existing } = await supabase.from('polls').select('id').eq('post_id', postId).limit(1);
          if (existing && existing.length > 0) {
            await supabase.from('polls').update({ question: pollQuestion.trim(), options: validPollOptions }).eq('id', existing[0].id);
          } else {
            await supabase.from('polls').insert([{ post_id: postId, question: pollQuestion.trim(), options: validPollOptions }]);
          }
        } else if (editId) {
          await supabase.from('polls').delete().eq('post_id', postId);
        }
      }

      if (editorDraftStorageKey) {
        try { window.localStorage.removeItem(editorDraftStorageKey); } catch {}
      }
      if (editId) {
        showToast('Article updated! ✅');
        logActivity('Updated article', form.title);
        setEditId(null);
        setForm(emptyForm);
        loadPosts();
      } else {
        showToast(publish ? 'Article published! 🎉' : 'Article saved as draft.');
        logActivity(publish ? 'Published article' : 'Saved article draft', form.title);
        setForm(emptyForm);
        loadPosts();
        setActiveSection('manage');
      }
    } catch {
      showToast('Connection error');
    }
    setSaving(false);
  };

  const handleDelete = async (id: string) => {
    try {
      const deletedPost = posts.find((p) => p.id === id);
      const { error } = await supabase.from('posts').delete().eq('id', id);
      if (error) showToast('Error: ' + error.message);
      else {
        showToast('Article deleted');
        setDeleteConfirm(null);
        loadPosts();
        logActivity('Deleted article', deletedPost?.title || `#${id}`);
      }
    } catch {
      showToast('Connection error');
    }
  };

  const togglePostSelect = (id: string) => setSelectedPosts((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const visibleManagePosts = posts.filter((post) => {
    const matchesStatus = articleStatusFilter === 'all'
      || (articleStatusFilter === 'published' && post.published !== false)
      || (articleStatusFilter === 'unpublished' && post.published === false)
      || (articleStatusFilter === 'featured' && post.featured === true)
      || (articleStatusFilter === 'breaking' && post.breaking === true);
    const matchesCategory = articleCategoryFilter === 'all' || post.category === articleCategoryFilter;
    const query = articleSearch.trim().toLowerCase();
    const matchesSearch = !query || [post.title, post.category, post.author].some((value) => (value || '').toLowerCase().includes(query));
    return matchesStatus && matchesCategory && matchesSearch;
  }).sort((a, b) => {
    if (articleSort === 'oldest') return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    if (articleSort === 'most-viewed') return (b.views || 0) - (a.views || 0);
    if (articleSort === 'title') return (a.title || '').localeCompare(b.title || '');
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
  const toggleSelectAll = () => setSelectedPosts((selected) => {
    const visibleIds = visibleManagePosts.map((post) => post.id);
    return visibleIds.length > 0 && visibleIds.every((id) => selected.includes(id))
      ? selected.filter((id) => !visibleIds.includes(id))
      : [...new Set([...selected, ...visibleIds])];
  });

  const handleBulkDelete = async () => {
    if (selectedPosts.length === 0) return;
    if (!window.confirm(`Delete ${selectedPosts.length} article(s)? This cannot be undone.`)) return;
    try {
      const { error } = await supabase.from('posts').delete().in('id', selectedPosts);
      if (error) showToast('Error: ' + error.message);
      else {
        showToast(`${selectedPosts.length} article(s) deleted`);
        setSelectedPosts([]);
        loadPosts();
      }
    } catch {
      showToast('Connection error');
    }
  };

  const handleBulkToggle = async (field: 'published' | 'featured' | 'breaking' | 'hot', value: boolean) => {
    if (selectedPosts.length === 0) return;
    try {
      const { error } = await supabase.from('posts').update({ [field]: value }).in('id', selectedPosts);
      if (error) showToast('Error: ' + error.message);
      else {
        showToast(`Updated ${selectedPosts.length} article(s)`);
        logActivity(`Bulk ${value ? 'enabled' : 'disabled'} ${field}`, `${selectedPosts.length} article(s)`);
        setSelectedPosts([]);
        loadPosts();
      }
    } catch {
      showToast('Connection error');
    }
  };

  const handleShareToFacebookGroup = (post: AdminPostRow) => {
    const articleUrl = window.location.origin + postPath(post);
    const shareText = post.title + '\n\n' + (post.excerpt || 'Read the latest report from NaijaToday.') + '\n\nRead the full story: ' + articleUrl + '\n\nFollow NaijaToday for more Nigerian news and updates.';
    setFacebookGroupDraft({ title: post.title, text: shareText });
    logActivity('Prepared Facebook Group post', post.title);
  };

  const copyFacebookGroupDraft = async () => {
    if (!facebookGroupDraft) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable');
      await navigator.clipboard.writeText(facebookGroupDraft.text);
      showToast('Post copied. Open the group and paste it into a new post.');
    } catch {
      const field = document.getElementById('facebook-group-post-draft') as HTMLTextAreaElement | null;
      if (field) { field.focus(); field.select(); const copied = document.execCommand('copy'); showToast(copied ? 'Post copied. Open the group and paste it into a new post.' : 'Select the text in the box and copy it manually.'); }
      else showToast('Select the post text and copy it manually.');
    }
  };
  const handleEdit = async (post: AdminPostRow) => {
    setForm({
      title: post.title,
      excerpt: post.excerpt ?? '',
      content: '',
      category: post.category,
      image: post.image || '📰',
      author: post.author || 'NaijaToday Desk',
      read_time: post.read_time || '3 min',
      breaking: post.breaking || false,
      hot: post.hot || false,
      featured: post.featured || false,
      sponsored: post.sponsored || false,
      tags: (post.tags || []).join(', '),
      pollQuestion: '',
      pollOptions: ['', ''],
    });
    setEditId(post.id);
    setActiveSection('new');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast('Loading article content...');
    try {
      const { data: full } = await supabase.from('posts').select('content').eq('id', post.id).maybeSingle();
      setForm((f) => ({ ...f, content: (full as { content?: string } | null)?.content || '' }));
      showToast('Editing article — make changes and click Update');
    } catch {
      showToast("⚠️ Couldn't load full content — try again");
    }
    try {
      const { data } = await supabase.from('polls').select('*').eq('post_id', post.id).limit(1);
      if (data && data.length > 0) {
        const p = data[0] as { question: string; options: string[] };
        setForm((f) => ({ ...f, pollQuestion: p.question, pollOptions: p.options.length >= 2 ? p.options : [...p.options, ''] }));
      }
    } catch {}
  };

  // ---------- Moderators ----------

  const loadModerators = async () => {
    try {
      const { data, error } = await supabase.from('moderators').select('email');
      if (!error && data) setModerators((data as { email: string }[]).map((m) => m.email));
    } catch {}
  };

  const loadModRequests = async () => {
    if (!isAdmin) return;
    try {
      const { data, error } = await supabase.from('mod_requests').select('*').order('requested_at', { ascending: false });
      if (!error && data) setModRequests(data as ModRequest[]);
    } catch {}
  };

  useEffect(() => {
    if (activeSection === 'moderators') loadModRequests();
  }, [activeSection]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveModerators = async (list: string[]) => {
    const toAdd = list.filter((e) => !moderators.includes(e));
    const toRemove = moderators.filter((e) => !list.includes(e));
    try {
      if (toAdd.length > 0) {
        const { error } = await supabase.from('moderators').insert(toAdd.map((email) => ({ email })));
        if (error) {
          showToast('Error adding moderator: ' + error.message);
          return;
        }
      }
      if (toRemove.length > 0) {
        const { error } = await supabase.from('moderators').delete().in('email', toRemove);
        if (error) {
          showToast('Error removing moderator: ' + error.message);
          return;
        }
      }
      setModerators(list);
    } catch (e) {
      showToast('Error updating moderators: ' + (e instanceof Error ? e.message : 'connection error'));
    }
  };

  // ---------- Reports ----------

  const loadReports = async () => {
    setLoadingReports(true);
    try {
      const [{ data: reportData, error }, { data: threadData }] = await Promise.all([
        supabase.from('forum_reports').select('*').eq('status', 'pending').order('created_at', { ascending: false }),
        supabase.from('forum_threads').select('*'),
      ]);
      if (error) {
        showToast('Could not load reports: ' + error.message);
      } else if (reportData) {
        setReports(reportData as ForumReport[]);
      }
      if (threadData) setForumThreads(threadData as ForumThread[]);
    } catch {
      showToast('Connection error loading reports');
    }
    setLoadingReports(false);
  };

  useEffect(() => {
    if (activeSection === 'reports') loadReports();
  }, [activeSection]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleResolveReport = async (reportId: number) => {
    try {
      const { error } = await supabase.from('forum_reports').update({ status: 'resolved' }).eq('id', reportId);
      if (error) {
        showToast('Error: ' + error.message);
        return;
      }
      setReports((r) => r.filter((x) => x.id !== reportId));
      showToast('Report resolved ✅');
    } catch {
      showToast('Connection error');
    }
  };

  const handleDeleteReported = async (report: ForumReport) => {
    try {
      if (report.target_type === 'thread') {
        await supabase.from('forum_threads').delete().eq('id', report.target_id);
        showToast('Thread deleted.');
      } else {
        await supabase.from('forum_replies').delete().eq('id', report.target_id);
        showToast('Reply deleted.');
      }
    } catch {
      showToast('Connection error');
    }
    await handleResolveReport(report.id);
  };

  const handleBanFromReport = async (email: string | undefined) => {
    if (!email) {
      showToast("No email on record for this author — can't ban directly here.");
      return;
    }
    if (!window.confirm(`Ban ${email} from posting to the forum?`)) return;
    try {
      const { error } = await supabase
        .from('banned_users')
        .insert([{ email: email.toLowerCase(), reason: 'Banned from Reports queue', banned_at: new Date().toISOString() }]);
      if (error) {
        showToast('Error: ' + error.message);
        return;
      }
      showToast(`${email} banned ✅`);
    } catch {
      showToast('Connection error');
    }
  };

  const filteredReports = reports.filter((report) => {
    const thread = forumThreads.find((item) => item.id === report.thread_id);
    const query = reportSearch.trim().toLowerCase();
    if (!query) return true;
    return [report.reason, report.reported_by, thread?.title || '', report.target_type]
      .some((value) => value.toLowerCase().includes(query));
  });

  const exportReports = () => {
    const rows = [
      ['Report ID', 'Content Type', 'Target ID', 'Thread', 'Reason', 'Reported By', 'Reported At'],
      ...filteredReports.map((report) => [
        String(report.id),
        report.target_type,
        String(report.target_id),
        forumThreads.find((item) => item.id === report.thread_id)?.title || '',
        report.reason,
        report.reported_by,
        report.created_at,
      ]),
    ];
    const csv = rows.map((row) => row.map((value) => '"' + value.replace(/"/g, '""') + '"').join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'naijatoday-forum-reports.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="admin-workspace-shell" style={{ maxWidth: 1000, margin: '0 auto', padding: '24px 16px' }}>
      <div
        style={{
          background: `linear-gradient(135deg, ${G.greenDark}, #0a2018)`,
          borderRadius: 12,
          padding: 24,
          marginBottom: 24,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <div style={{ fontSize: 22, fontWeight: 700, color: '#fff', fontFamily: 'Georgia,serif' }}>⚡ NaijaToday Editorial Workspace</div>
          <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.7)', marginTop: 4 }}>Draft, review and manage NaijaToday content</div>
        </div>
        <div className="admin-workspace-meta" style={{ display: 'flex', gap: 8, minWidth: 0, flexWrap: 'wrap' }}>
          <div style={{ background: 'rgba(255,255,255,0.1)', borderRadius: 8, padding: '8px 16px', fontSize: 13, color: '#fff', overflowWrap: 'anywhere', minWidth: 0 }}>👤 {userEmail}</div>
          <div style={{ background: G.green, borderRadius: 8, padding: '8px 16px', fontSize: 13, color: '#fff', fontWeight: 600 }}>{posts.length} Articles</div>
        </div>
      </div>

      {isAdmin && <AdminDiagnostic userEmail={userEmail} />}

      <div className={`admin-hybrid-layout${adminNavCollapsed ? " is-collapsed" : ""}`}>
        <AdminNavigation
          groups={visibleMenuGroups}
          activeSection={activeSection}
          onNavigate={setActiveSection}
          darkMode={darkMode}
          card={card}
          border={border}
          text={text}
          muted={muted}
          isAdmin={isAdmin}
          collapsed={adminNavCollapsed}
          onCollapsedChange={setAdminNavCollapsed}
          badgeCounts={{
            manage: activityStats.draftArticles,
            'story-tips': activityStats.readerTips,
            forum: activityStats.forumQueue,
            reports: activityStats.reports,
            'ai-newsroom': activityStats.aiReview + activityStats.aiFailed,
            'publishing-monitor': activityStats.facebookPending + activityStats.facebookFailed,
          }}
        />
        <main ref={sectionTopRef} className="admin-hybrid-content" style={{ minWidth: 0, scrollMarginTop: 24 }}>


      {!BUILT_TABS.has(activeSection) && (
        <div style={{ textAlign: 'center', padding: 60, color: muted, background: card, border: `1px solid ${border}`, borderRadius: 12 }}>
          <div style={{ fontSize: 44, marginBottom: 12 }}>🚧</div>
          <div style={{ fontSize: 16, fontWeight: 700, color: text, marginBottom: 6 }}>This tab is coming in a future update</div>
          <div style={{ fontSize: 13 }}>The core publishing workflow (Analytics, Write, Manage, Moderators, Reports) is live — the rest is on the way.</div>
        </div>
      )}

      {isAdmin && activeSection === 'command-centre' && (
        <section style={{ display: 'grid', gap: 16 }}>
          <div style={{ background: `linear-gradient(135deg, ${G.greenDark}, #0a2018)`, borderRadius: 14, padding: 22, color: '#fff' }}>
            <div style={{ fontSize: 11, letterSpacing: 1.2, fontWeight: 800, opacity: 0.75 }}>NAIJATODAY ADMIN</div>
            <div style={{ fontSize: 24, fontWeight: 850, marginTop: 5 }}>⚡ Command Centre</div>
            <div style={{ fontSize: 13, opacity: 0.8, marginTop: 5 }}>Your editorial operations at a glance. Open a workspace or clear the next pending task.</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 17 }}>
              {[
                ['new', '＋ Write article'],
                ['manage', '📋 Manage articles'],
                ['ai-newsroom', '🤖 AI Newsroom'],
                ['editorial-workflow', '🗂️ Editorial workflow'],
                ['activity-centre', '🔔 Activity Centre'],
                ['publishing-monitor', '📣 Publishing Operations'],
              ].map(([key, label]) => (
                <button key={key} type="button" onClick={() => setActiveSection(key)} style={{ border: '1px solid rgba(255,255,255,0.25)', background: 'rgba(255,255,255,0.12)', color: '#fff', borderRadius: 8, padding: '9px 12px', fontSize: 12, fontWeight: 750, cursor: 'pointer' }}>{label}</button>
              ))}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: 10 }}>
            {([
              ['Unpublished articles', activityStats.draftArticles, 'manage', '✍️'],
              ['Reader tips', activityStats.readerTips, 'story-tips', '📨'],
              ['Forum approvals', activityStats.forumQueue, 'forum', '💬'],
              ['Open reports', activityStats.reports, 'reports', '🚩'],
              ['AI drafts to review', activityStats.aiReview, 'ai-newsroom', '🤖'],
              ['AI generation failures', activityStats.aiFailed, 'ai-newsroom', '⚠️'],
              ['Facebook publishing failures', activityStats.facebookFailed, 'publishing-monitor', '📣'],
              ['Scheduled articles', activityStats.scheduledArticles, 'publishing-monitor', '🗓️'],
              ['Facebook queue waiting', activityStats.facebookPending, 'publishing-monitor', '⏳'],
            ] as [string, number, string, string][]).map(([label, count, destination, icon]) => (
              <button key={label} type="button" onClick={() => setActiveSection(destination)} style={{ textAlign: 'left', padding: 14, border: `1px solid ${border}`, borderRadius: 10, background: card, color: text, cursor: 'pointer' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 18 }}>{icon}</span>
                  <span style={{ fontSize: 22, fontWeight: 850, color: count > 0 ? (label.toLowerCase().includes('failure') ? '#d04438' : G.green) : muted }}>{count}</span>
                </div>
                <div style={{ fontSize: 11, color: muted, marginTop: 8 }}>{label}</div>
              </button>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
            <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 17 }}>
              <div style={{ color: text, fontSize: 14, fontWeight: 800, marginBottom: 10 }}>Publishing health</div>
              {activityStats.facebookFailed > 0 || activityStats.aiFailed > 0 ? (
                <div style={{ display: 'grid', gap: 8 }}>
                  {activityStats.facebookFailed > 0 && <button type="button" onClick={() => setActiveSection('publishing-monitor')} style={{ textAlign: 'left', border: '1px solid #d98b83', borderRadius: 8, background: darkMode ? '#321f24' : '#fff5f3', color: text, padding: 10, cursor: 'pointer', fontSize: 12 }}>⚠️ {activityStats.facebookFailed} Facebook queue item(s) failed — inspect publishing tools</button>}
                  {activityStats.aiFailed > 0 && <button type="button" onClick={() => setActiveSection('ai-newsroom')} style={{ textAlign: 'left', border: '1px solid #d98b83', borderRadius: 8, background: darkMode ? '#321f24' : '#fff5f3', color: text, padding: 10, cursor: 'pointer', fontSize: 12 }}>⚠️ {activityStats.aiFailed} AI generation failure(s) — inspect AI Newsroom</button>}
                </div>
              ) : <div style={{ fontSize: 12, color: muted }}>No failed Facebook or AI generation jobs are currently recorded.</div>}
              <button type="button" onClick={() => setActiveSection('activity-centre')} style={{ marginTop: 12, border: `1px solid ${border}`, borderRadius: 8, background: darkMode ? '#182334' : '#f2f5f8', color: text, padding: '8px 11px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>Open full Activity Centre →</button>
            </div>
            <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 17 }}>
              <div style={{ color: text, fontSize: 14, fontWeight: 800, marginBottom: 10 }}>Recent admin activity</div>
              {activityLoading && activityEntries.length === 0 ? <div style={{ color: muted, fontSize: 12 }}>Loading recent activity…</div> : activityEntries.length === 0 ? <div style={{ color: muted, fontSize: 12 }}>No activity has been recorded yet.</div> : (
                <div style={{ display: 'grid', gap: 9 }}>
                  {activityEntries.slice(0, 5).map((entry) => (
                    <div key={entry.id} style={{ borderBottom: `1px solid ${border}`, paddingBottom: 8 }}>
                      <div style={{ color: text, fontSize: 12, fontWeight: 750 }}>{entry.action.replace(/_/g, ' ')}</div>
                      {entry.detail && <div style={{ color: muted, fontSize: 11, marginTop: 2 }}>{entry.detail}</div>}
                      <time dateTime={entry.created_at} style={{ color: muted, fontSize: 10 }}>{new Date(entry.created_at).toLocaleString('en-NG', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</time>
                    </div>
                  ))}
                </div>
              )}
              <button type="button" onClick={() => setActiveSection('activity-centre')} style={{ marginTop: 8, border: 'none', background: 'transparent', color: G.green, padding: 0, fontSize: 12, fontWeight: 750, cursor: 'pointer' }}>View activity log →</button>
            </div>
          </div>
        </section>
      )}

      {isAdmin && activeSection === 'activity-centre' && (
        <section style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
            <div>
              <div style={{ fontSize: 19, fontWeight: 800, color: text }}>🔔 Admin Activity Centre</div>
              <div style={{ color: muted, fontSize: 12, marginTop: 3 }}>Review queues, publishing alerts and recent administrator and system activity</div>
            </div>
            <button type="button" onClick={() => { loadActivityCentre(); loadFacebookQueue(); }} disabled={activityLoading || facebookQueueLoading} style={{ border: `1px solid ${border}`, borderRadius: 8, padding: '9px 13px', background: darkMode ? '#182334' : '#f2f5f8', color: text, cursor: activityLoading ? 'wait' : 'pointer', fontWeight: 700 }}>
              {activityLoading ? 'Refreshing…' : '↻ Refresh'}
            </button>
          </div>
          {activityError && <div role="alert" style={{ padding: 12, marginBottom: 14, borderRadius: 8, background: darkMode ? '#3b1d22' : '#fff0ef', color: darkMode ? '#ffb4ae' : '#a3261c', fontSize: 13 }}>{activityError}</div>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: 10, marginBottom: 20 }}>
            {([
              ['Unpublished articles', activityStats.draftArticles, 'manage'],
              ['Reader tips to review', activityStats.readerTips, 'story-tips'],
              ['Forum approvals', activityStats.forumQueue, 'forum'],
              ['Open reports', activityStats.reports, 'reports'],
              ['AI drafts to review', activityStats.aiReview, 'ai-newsroom'],
              ['AI generation failures', activityStats.aiFailed, 'ai-newsroom'],
            ] as [string, number, string][]).map(([label, count, destination]) => (
              <button key={label} type="button" onClick={() => setActiveSection(destination)} style={{ textAlign: 'left', padding: 13, border: `1px solid ${border}`, borderRadius: 9, background: darkMode ? '#111827' : '#f7f9fc', color: text, cursor: 'pointer' }}>
                <div style={{ fontSize: 22, fontWeight: 800, color: count > 0 ? (label.includes('failures') ? '#d04438' : G.green) : muted }}>{count}</div>
                <div style={{ fontSize: 11, color: muted, marginTop: 3 }}>{label}</div>
              </button>
            ))}
          </div>
          <div style={{ marginBottom: 18 }}>
            <div style={{ fontSize: 14, fontWeight: 800, color: text, marginBottom: 9 }}>System alerts</div>
            {activityStats.aiFailed > 0 || activityStats.facebookFailed > 0 ? (
              <div style={{ display: 'grid', gap: 8 }}>
                {activityStats.aiFailed > 0 && <button type="button" onClick={() => setActiveSection('ai-newsroom')} style={{ textAlign: 'left', padding: 12, borderRadius: 8, border: `1px solid ${darkMode ? '#7f3434' : '#f0c2bd'}`, background: darkMode ? '#321f24' : '#fff5f3', color: text, cursor: 'pointer' }}>⚠️ <strong>{activityStats.aiFailed} AI generation failures</strong><span style={{ display: 'block', color: muted, fontSize: 12, marginTop: 3 }}>Open AI Newsroom to inspect failed items and their recorded error messages.</span></button>}
                {activityStats.facebookFailed > 0 && <button type="button" onClick={() => setActiveSection('publishing-monitor')} style={{ textAlign: 'left', padding: 12, borderRadius: 8, border: `1px solid ${darkMode ? '#7f3434' : '#f0c2bd'}`, background: darkMode ? '#321f24' : '#fff5f3', color: text, cursor: 'pointer' }}>⚠️ <strong>{activityStats.facebookFailed} Facebook publishing failures</strong><span style={{ display: 'block', color: muted, fontSize: 12, marginTop: 3 }}>Open Publishing Operations to inspect the Facebook queue and publishing history.</span></button>}
              </div>
            ) : <div style={{ padding: 12, borderRadius: 8, background: darkMode ? '#142b22' : '#edf7f0', color: darkMode ? '#a8e0bd' : '#216b3e', fontSize: 13 }}>✓ No failed Facebook publishing or AI generation jobs are currently recorded.</div>}
          </div>
          <div style={{ borderTop: `1px solid ${border}`, paddingTop: 14 }}>
            <div style={{ color: muted, fontSize: 12, marginBottom: 9 }}>For searchable history, date filters and CSV export, use the detailed Activity Log under Admin Tools.</div>
            <button type="button" onClick={() => setActiveSection('tools')} style={{ border: `1px solid ${border}`, borderRadius: 8, padding: '9px 12px', background: darkMode ? '#182334' : '#f2f5f8', color: text, fontWeight: 700, cursor: 'pointer' }}>Open Admin Tools → Activity Log</button>
          </div>
        </section>
      )}

            {isAdmin && activeSection === 'publishing-monitor' && (
        <section style={{ display: 'grid', gap: 14 }}>
          <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontSize: 19, fontWeight: 800, color: text }}>📣 Publishing Operations</div>
                <div style={{ color: muted, fontSize: 12, marginTop: 3 }}>Scheduled article publishing and Facebook Page distribution queue</div>
              </div>
              <button type="button" onClick={loadActivityCentre} disabled={activityLoading} style={{ border: `1px solid ${border}`, borderRadius: 8, padding: '9px 13px', background: darkMode ? '#182334' : '#f2f5f8', color: text, cursor: activityLoading ? 'wait' : 'pointer', fontWeight: 700 }}>{activityLoading ? 'Refreshing…' : '↻ Refresh status'}</button>
            </div>
            {activityError && <div role="alert" style={{ padding: 12, marginTop: 12, borderRadius: 8, background: darkMode ? '#3b1d22' : '#fff0ef', color: darkMode ? '#ffb4ae' : '#a3261c', fontSize: 13 }}>{activityError}</div>}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: 10, marginTop: 18 }}>
              {([
                ['Scheduled articles', activityStats.scheduledArticles, '🗓️'],
                ['Facebook waiting', activityStats.facebookPending, '⏳'],
                ['Facebook processing', activityStats.facebookProcessing, '🔄'],
                ['Facebook published', activityStats.facebookPublished, '✓'],
                ['Facebook failed', activityStats.facebookFailed, '⚠️'],
              ] as [string, number, string][]).map(([label, count, icon]) => (
                <button key={label} type="button"
                  onClick={() => {
                    if (label === 'Scheduled articles') {
                      document.getElementById('scheduled-articles-queue')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    } else {
                      const nextStatus = label === 'Facebook waiting' ? 'pending' : label === 'Facebook processing' ? 'processing' : label === 'Facebook published' ? 'published' : 'failed';
                      setFacebookQueueStatus(nextStatus);
                      setFacebookQueueSearch('');
                      document.getElementById('facebook-publishing-queue')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }
                  }}
                  aria-label={`View ${label} queue records`}
                  style={{ textAlign: 'left', padding: 14, border: `1px solid ${border}`, borderRadius: 10, background: darkMode ? '#111827' : '#f7f9fc', color: text, cursor: 'pointer', transition: 'border-color .15s, transform .15s' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><span>{icon}</span><strong style={{ color: label.includes('failed') && count > 0 ? '#d04438' : text, fontSize: 23 }}>{count}</strong></div>
                  <div style={{ color: muted, fontSize: 11, marginTop: 7 }}>{label}</div>
                  <div style={{ color: muted, fontSize: 9, marginTop: 5 }}>View records ↘</div>
                </button>
              ))}
            </div>
            <div style={{ color: muted, fontSize: 11, marginTop: 12 }}>The scheduled publisher checks every five minutes. This screen refreshes on demand and does not run background polling.</div>
          </div>

          <div id="scheduled-articles-queue" style={{ scrollMarginTop: 24, background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 20 }}>
            <div style={{ fontSize: 15, fontWeight: 800, color: text, marginBottom: 12 }}>🗓️ Upcoming scheduled articles</div>
            {scheduledEntries.length === 0 ? <div style={{ color: muted, fontSize: 13 }}>There are no articles currently waiting for scheduled publication.</div> : (
              <div style={{ display: 'grid', gap: 0 }}>
                {scheduledEntries.map((entry) => (
                  <div key={entry.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 12, padding: '11px 2px', borderBottom: `1px solid ${border}` }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ color: text, fontSize: 12, fontWeight: 750 }}>{entry.title}</div>
                      <div style={{ color: muted, fontSize: 11, marginTop: 3 }}>{entry.category || 'Uncategorised'}</div>
                    </div>
                    <div style={{ color: muted, fontSize: 11, textAlign: 'right', whiteSpace: 'nowrap' }}>{entry.scheduled_at ? new Date(entry.scheduled_at).toLocaleString('en-NG', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Time not set'}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div id="facebook-publishing-queue" style={{ scrollMarginTop: 24, background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
              <div>
                <div style={{ fontSize: 15, fontWeight: 800, color: text }}>📬 Facebook Publishing Queue</div>
                <div style={{ color: muted, fontSize: 12, marginTop: 3 }}>All queue records, including waiting, failed and published posts. Review each item before retrying.</div>
                <div style={{ color: muted, fontSize: 11, marginTop: 7, lineHeight: 1.5 }}>Publishing limits: minimum 15 minutes between posts · maximum 4 posts per rolling hour · maximum 20 posts per rolling 24 hours. The scheduler checks every five minutes; queue items wait until all limits allow publishing.</div>
              </div>
              <div style={{ color: muted, fontSize: 11 }}>{facebookQueueEntries.length} records</div>
            </div>
            {facebookQueueError && <div role="alert" style={{ padding: 11, marginBottom: 12, borderRadius: 8, background: darkMode ? '#3b1d22' : '#fff0ef', color: darkMode ? '#ffb4ae' : '#a3261c', fontSize: 12 }}>{facebookQueueError}</div>}
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(150px, 1fr) minmax(180px, 2fr)', gap: 9, marginBottom: 14 }}>
              <select aria-label="Filter Facebook queue by status" value={facebookQueueStatus} onChange={(event) => setFacebookQueueStatus(event.target.value as typeof facebookQueueStatus)} style={{ padding: '10px 12px', border: `1px solid ${border}`, borderRadius: 8, background: darkMode ? '#111520' : '#f5f7fa', color: text }}>
                <option value="all">All statuses</option>
                <option value="pending">Waiting</option>
                <option value="processing">Processing</option>
                <option value="failed">Failed</option>
                <option value="published">Published</option>
              </select>
              <input aria-label="Search Facebook publishing queue" value={facebookQueueSearch} onChange={(event) => setFacebookQueueSearch(event.target.value)} placeholder="Search headline or error…" style={{ padding: '10px 12px', border: `1px solid ${border}`, borderRadius: 8, background: darkMode ? '#111520' : '#f5f7fa', color: text, minWidth: 0 }} />
            </div>
            {facebookQueueLoading && facebookQueueEntries.length === 0 ? <div style={{ color: muted, fontSize: 13 }}>Loading Facebook queue…</div> : (() => {
              const visibleQueue = facebookQueueEntries.filter((entry) =>
                (facebookQueueStatus === 'all' || entry.status === facebookQueueStatus) &&
                (!facebookQueueSearch.trim() || `${entry.title} ${entry.last_error || ''}`.toLowerCase().includes(facebookQueueSearch.trim().toLowerCase()))
              );
              if (!visibleQueue.length) return <div style={{ color: muted, fontSize: 13, padding: '12px 0' }}>No queue records match this filter.</div>;
              return <div style={{ display: 'grid', gap: 0 }}>
                {visibleQueue.map((entry) => (
                  <div key={entry.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 12, padding: '13px 2px', borderBottom: `1px solid ${border}` }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ color: text, fontSize: 12, fontWeight: 750 }}>{entry.title}</div>
                      <div style={{ color: muted, fontSize: 11, marginTop: 4 }}>{entry.content_type.replace(/_/g, ' ')} · {entry.attempts} attempt(s) · Added {new Date(entry.created_at).toLocaleString('en-NG', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</div>
                      {!entry.content_available && <div style={{ color: '#d97706', fontSize: 11, marginTop: 5 }}>The linked article is unpublished or the forum thread is not approved. This item cannot be retried.</div>}
                      {entry.last_error && <div style={{ color: entry.status === 'failed' ? '#d04438' : muted, fontSize: 11, marginTop: 6, overflowWrap: 'anywhere' }}>Last error: {entry.last_error}</div>}
                      {entry.facebook_post_id && <a href={`https://www.facebook.com/${entry.facebook_post_id}`} target="_blank" rel="noreferrer" style={{ display: 'inline-block', color: G.green, fontSize: 11, marginTop: 5, fontWeight: 700 }}>Open Facebook post ↗</a>}
                      {entry.status === 'failed' && entry.content_available && !entry.facebook_post_id && (
                        <button type="button" onClick={() => retryFacebookQueueItem(entry)} disabled={retryingFacebookId === entry.id} style={{ marginTop: 8, border: '1px solid #d6a35b', borderRadius: 7, background: darkMode ? '#342819' : '#fff7e8', color: darkMode ? '#ffd79a' : '#80520d', padding: '7px 10px', fontSize: 11, fontWeight: 800, cursor: retryingFacebookId === entry.id ? 'wait' : 'pointer' }}>
                          {retryingFacebookId === entry.id ? 'Requeueing…' : 'Review & requeue this post'}
                        </button>
                      )}
                    </div>
                    <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <span style={{ display: 'inline-block', padding: '3px 7px', borderRadius: 12, background: entry.status === 'published' ? (darkMode ? '#173526' : '#e8f5ec') : entry.status === 'failed' ? (darkMode ? '#3b1d22' : '#fff0ef') : (darkMode ? '#202b3b' : '#eef2f7'), color: entry.status === 'published' ? G.green : entry.status === 'failed' ? '#d04438' : text, fontSize: 10, fontWeight: 800 }}>{entry.status.toUpperCase()}</span>
                      <div style={{ color: muted, fontSize: 10, marginTop: 6 }}>{new Date(entry.published_at || entry.last_attempt_at || entry.created_at).toLocaleString('en-NG', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
                    </div>
                  </div>
                ))}
              </div>;
            })()}
          </div>

          <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 20 }}>
            <div style={{ fontSize: 15, fontWeight: 800, color: text, marginBottom: 12 }}>Recent Facebook publishing history</div>
            {publishingEntries.length === 0 ? <div style={{ color: muted, fontSize: 13 }}>No Facebook queue records are available yet.</div> : (
              <div style={{ display: 'grid', gap: 0 }}>
                {publishingEntries.map((entry) => (
                  <div key={entry.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 12, padding: '12px 2px', borderBottom: `1px solid ${border}` }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ color: text, fontSize: 12, fontWeight: 750 }}>{entry.title}</div>
                      <div style={{ color: muted, fontSize: 11, marginTop: 3 }}>{entry.content_type.replace(/_/g, ' ')} · {entry.attempts} attempt(s)</div>
                      {entry.last_error && <div style={{ color: '#d04438', fontSize: 11, marginTop: 4, overflowWrap: 'anywhere' }}>Last error: {entry.last_error}</div>}
                      {entry.facebook_post_id && <a href={`https://www.facebook.com/${entry.facebook_post_id}`} target="_blank" rel="noreferrer" style={{ display: 'inline-block', color: G.green, fontSize: 11, marginTop: 4, fontWeight: 700 }}>Open Facebook post ↗</a>}
                    </div>
                    <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <span style={{ display: 'inline-block', padding: '3px 7px', borderRadius: 12, background: entry.status === 'published' ? (darkMode ? '#173526' : '#e8f5ec') : entry.status === 'failed' ? (darkMode ? '#3b1d22' : '#fff0ef') : (darkMode ? '#202b3b' : '#eef2f7'), color: entry.status === 'published' ? G.green : entry.status === 'failed' ? '#d04438' : text, fontSize: 10, fontWeight: 800 }}>{entry.status.toUpperCase()}</span>
                      <div style={{ color: muted, fontSize: 10, marginTop: 6 }}>{new Date(entry.published_at || entry.last_attempt_at || entry.created_at).toLocaleString('en-NG', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {isAdmin && activeSection === 'overview' && <NewsroomAnalytics />}

      {activeSection === 'new' && (
        <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 24 }}>
          <div style={{ fontSize: 18, fontWeight: 700, color: text, marginBottom: 20, fontFamily: 'Georgia,serif' }}>
            {editId ? '✏️ Edit Article' : '✍️ Write New Article'}
          </div>

          {draftRecovery && (
            <div role="status" style={{ border: `1px solid ${G.green}66`, background: darkMode ? '#172b25' : '#effaf4', borderRadius: 10, padding: 12, marginBottom: 18 }}>
              <div style={{ color: text, fontSize: 13, fontWeight: 800 }}>🛟 Your unfinished article has been restored automatically</div>
              <div style={{ color: muted, fontSize: 12, lineHeight: 1.5, marginTop: 5 }}>
                {draftRecovery.form.title.trim() ? `“${draftRecovery.form.title.trim()}”` : 'Untitled article'}{draftRecovery.savedAt ? ` · Last saved ${new Date(draftRecovery.savedAt).toLocaleString('en-NG')}` : ''}
              </div>
              <div style={{ color: muted, fontSize: 10, marginTop: 6 }}>Your article is back in the editor and remains unpublished until you choose to save or publish it.</div>
              <button type="button" onClick={() => { if (editorDraftStorageKey) { try { window.localStorage.removeItem(editorDraftStorageKey); } catch {} } setDraftRecovery(null); }} style={{ marginTop: 9, background: 'transparent', color: text, border: `1px solid ${border}`, borderRadius: 7, padding: '7px 10px', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>Stop keeping this recovery copy</button>
            </div>
          )}

          <label style={{ fontSize: 13, fontWeight: 600, color: muted, display: 'block', marginBottom: 6 }}>Article Title *</label>
          <input
            type="text"
            placeholder="Enter a compelling headline..."
            style={{ ...inp, fontSize: 16, fontWeight: 600 }}
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          />

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <div>
              <label style={{ fontSize: 13, fontWeight: 600, color: muted, display: 'block', marginBottom: 6 }}>Category *</label>
              <select style={inp} value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}>
                {CATEGORIES.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.icon} {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 13, fontWeight: 600, color: muted, display: 'block', marginBottom: 6 }}>Article Icon</label>
              <select
                style={inp}
                value={form.image.startsWith('http') ? 'url' : form.image}
                onChange={(e) => {
                  if (e.target.value !== 'url') setForm((f) => ({ ...f, image: e.target.value }));
                }}
              >
                <option value="url">🔗 Use Image URL (paste below)</option>
                {EMOJIS.map((e) => (
                  <option key={e} value={e}>
                    {e} {e}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <input
            type="text"
            placeholder="Paste image URL from Cloudinary or elsewhere..."
            style={{ ...inp, marginTop: -8 }}
            value={form.image.startsWith('http') ? form.image : ''}
            onChange={(e) => setForm((f) => ({ ...f, image: e.target.value || '📰' }))}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: -8, marginBottom: 12 }}>
            <input ref={imgInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleImageUpload} />
            <button
              type="button"
              onClick={() => imgInputRef.current?.click()}
              disabled={uploadingImage}
              style={{ background: G.green, color: '#fff', border: 'none', borderRadius: 8, padding: '9px 18px', fontSize: 13, fontWeight: 700, cursor: uploadingImage ? 'not-allowed' : 'pointer' }}
            >
              {uploadingImage ? '⏳ Uploading…' : '☁️ Upload to Cloudinary'}
            </button>
            <span style={{ fontSize: 11, color: muted }}>auto-compressed · uploads to Cloudinary CDN · or paste a URL above</span>
          </div>
          <div style={{ background: darkMode ? '#111827' : '#f3f7f5', border: `1px solid ${border}`, borderRadius: 10, padding: 14, marginBottom: 14 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: text, marginBottom: 5 }}>✨ AI Editorial Image Generator</div>
            <div style={{ fontSize: 12, color: muted, marginBottom: 10 }}>
              Generate an image from your article automatically, or describe the exact visual you want below. Uses Cloudflare Workers AI and saves the result to Cloudinary.
            </div>
            <label style={{ fontSize: 12, fontWeight: 700, color: muted, display: 'block', marginBottom: 6 }}>Your image prompt (optional)</label>
            <textarea
              value={articleImagePrompt}
              onChange={(e) => setArticleImagePrompt(e.target.value)}
              placeholder="Example: A wide editorial illustration of a busy Lagos market at sunrise, traders arranging fresh produce, warm natural light, professional news photography style..."
              maxLength={1000}
              rows={3}
              style={{ ...inp, minHeight: 76, resize: 'vertical', marginBottom: 8 }}
            />
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handleGenerateManualArticleImage}
                disabled={generatingArticleImage}
                style={{ background: G.green, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 16px', fontSize: 13, fontWeight: 700, cursor: generatingArticleImage ? 'not-allowed' : 'pointer', opacity: generatingArticleImage ? 0.7 : 1 }}
              >
                {generatingArticleImage ? '⏳ Generating image…' : articleImagePrompt.trim() ? '🎨 Generate from My Prompt' : '✨ Generate from Article'}
              </button>
              <button
                type="button"
                onClick={() => setArticleImagePrompt('')}
                disabled={!articleImagePrompt || generatingArticleImage}
                style={{ background: 'none', color: muted, border: `1px solid ${border}`, borderRadius: 8, padding: '9px 12px', fontSize: 12, cursor: !articleImagePrompt || generatingArticleImage ? 'not-allowed' : 'pointer' }}
              >
                Clear prompt
              </button>
              <span style={{ fontSize: 11, color: muted }}>Free daily allocation applies; generation may be limited by Cloudflare usage.</span>
            </div>
          </div>
          {form.image.startsWith('http') && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={form.image}
              alt="Article featured image preview"
              style={{ width: '100%', maxHeight: 240, objectFit: 'cover', borderRadius: 8, marginBottom: 12 }}
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <div>
              <label style={{ fontSize: 13, fontWeight: 600, color: muted, display: 'block', marginBottom: 6 }}>Author Name</label>
              <input type="text" placeholder="e.g. Chidi Okonkwo" style={inp} value={form.author} onChange={(e) => setForm((f) => ({ ...f, author: e.target.value }))} />
            </div>
            <div>
              <label style={{ fontSize: 13, fontWeight: 600, color: muted, display: 'block', marginBottom: 6 }}>Read Time</label>
              <select style={inp} value={form.read_time} onChange={(e) => setForm((f) => ({ ...f, read_time: e.target.value }))}>
                {['1 min', '2 min', '3 min', '4 min', '5 min', '6 min', '7 min', '8 min', '10 min'].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label style={{ fontSize: 13, fontWeight: 600, color: muted, display: 'block', marginBottom: 6 }}>
            Short Summary / Excerpt * <span style={{ fontWeight: 400 }}>(shown on homepage cards)</span>
          </label>
          <textarea
            placeholder="Write a 1-2 sentence summary of the article that will appear on the homepage..."
            style={{ ...inp, minHeight: 80, resize: 'vertical' }}
            value={form.excerpt}
            onChange={(e) => setForm((f) => ({ ...f, excerpt: e.target.value }))}
          />

          <label style={{ fontSize: 13, fontWeight: 600, color: muted, display: 'block', marginBottom: 6 }}>
            Full Article Content * <span style={{ fontWeight: 400 }}>(formatted text — use the toolbar, or &lt;/&gt; HTML to edit the code)</span>
          </label>
          <RichTextEditor key={editId || 'new'} value={form.content} onChange={(html) => setForm((f) => ({ ...f, content: html }))} />

          {!isWriter && internalLinkSuggestions.length > 0 && (
            <section aria-label="Internal link suggestions" style={{ border: `1px solid ${border}`, borderRadius: 10, padding: 14, margin: '12px 0 18px', background: darkMode ? '#111925' : '#f7f9fc' }}>
              <div style={{ fontSize: 13, fontWeight: 800, color: text, marginBottom: 4 }}>🔗 Suggested internal links</div>
              <div style={{ fontSize: 11, color: muted, marginBottom: 10 }}>Relevant published NaijaToday stories based on this article's category and tags. Add only links that genuinely support the paragraph.</div>
              {internalLinkSuggestions.map((suggestion) => {
                const href = postPath(suggestion);
                const alreadyLinked = form.content.includes(href);
                const safeTitle = suggestion.title.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
                return (
                  <div key={suggestion.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '8px 0', borderTop: `1px solid ${border}` }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 650, color: text }}>{suggestion.title}</div>
                      <div style={{ fontSize: 10, color: muted }}>{suggestion.category || 'News'}</div>
                    </div>
                    <button
                      type="button"
                      disabled={alreadyLinked}
                      onClick={() => setForm((current) => ({
                        ...current,
                        content: current.content + `\n<p>Related coverage: <a href="${href}">${safeTitle}</a>.</p>`,
                      }))}
                      style={{ flexShrink: 0, border: `1px solid ${border}`, borderRadius: 7, background: alreadyLinked ? 'transparent' : G.green + '18', color: alreadyLinked ? muted : G.green, padding: '6px 9px', fontSize: 11, fontWeight: 700, cursor: alreadyLinked ? 'default' : 'pointer' }}
                    >
                      {alreadyLinked ? 'Added' : 'Insert link'}
                    </button>
                  </div>
                );
              })}
            </section>
          )}

          <label style={{ fontSize: 13, fontWeight: 600, color: muted, display: 'block', marginBottom: 6 }}>
            Tags <span style={{ fontWeight: 400 }}>(comma-separated — helps with related articles &amp; discovery)</span>
          </label>
          <input type="text" placeholder="e.g. davido, afrobeats, world cup" style={inp} value={form.tags} onChange={(e) => setForm((f) => ({ ...f, tags: e.target.value }))} />

          <label style={{ fontSize: 13, fontWeight: 600, color: muted, display: 'block', marginBottom: 6 }}>
            🗳️ Poll <span style={{ fontWeight: 400 }}>(optional — leave blank for no poll)</span>
          </label>
          <input
            type="text"
            placeholder="Poll question, e.g. Should Davido take a political break?"
            style={inp}
            value={form.pollQuestion}
            onChange={(e) => setForm((f) => ({ ...f, pollQuestion: e.target.value }))}
          />
          {form.pollOptions.map((opt, i) => (
            <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <input
                type="text"
                placeholder={`Option ${i + 1}`}
                style={{ ...inp, marginBottom: 0, flex: 1 }}
                value={opt}
                onChange={(e) =>
                  setForm((f) => ({ ...f, pollOptions: f.pollOptions.map((o, oi) => (oi === i ? e.target.value : o)) }))
                }
              />
              {form.pollOptions.length > 2 && (
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, pollOptions: f.pollOptions.filter((_, oi) => oi !== i) }))}
                  style={{ background: 'none', border: `1px solid ${G.red}`, color: G.red, borderRadius: 8, padding: '0 14px', cursor: 'pointer' }}
                >
                  ✕
                </button>
              )}
            </div>
          ))}
          {form.pollOptions.length < 6 && (
            <button
              type="button"
              onClick={() => setForm((f) => ({ ...f, pollOptions: [...f.pollOptions, ''] }))}
              style={{ background: 'none', border: `1px solid ${border}`, color: muted, borderRadius: 8, padding: '8px 16px', fontSize: 12, cursor: 'pointer', marginBottom: 16 }}
            >
              + Add Option
            </button>
          )}

          <div style={{ display: 'flex', gap: 16, marginBottom: 20, flexWrap: 'wrap' }}>
            {(
              [
                ['breaking', '🔴 Breaking News', G.red],
                ['hot', '🔥 Hot / Trending', G.gold],
                ['featured', '⭐ Featured (Carousel)', G.green],
                ['sponsored', '💰 Sponsored Post', '#a855f7'],
              ] as const
            ).map(([key, label, color]) => (
              <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 14, color: text }}>
                <input
                  type="checkbox"
                  checked={form[key]}
                  onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.checked }))}
                  style={{ width: 16, height: 16, accentColor: color }}
                />
                {label}
              </label>
            ))}
          </div>

          {!isWriter && (
            <section aria-label="Publishing readiness check" style={{ border: `1px solid ${border}`, borderRadius: 10, padding: 14, marginBottom: 18, background: darkMode ? '#111925' : '#f7f9fc' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
                <div style={{ fontSize: 13, fontWeight: 800, color: text }}>📋 Publishing readiness</div>
                <div style={{ fontSize: 11, fontWeight: 700, color: publishChecks.every((check) => check.ok || check.advisory) ? G.green : G.gold }}>
                  {publishChecks.filter((check) => check.ok).length} of {publishChecks.length} checks passed
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 8 }}>
                {publishChecks.map((check) => (
                  <div key={check.label} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 11, color: text }}>
                    <span aria-hidden="true" style={{ color: check.ok ? G.green : check.advisory ? G.gold : G.red, fontWeight: 900 }}>{check.ok ? '✓' : check.advisory ? '!' : '○'}</span>
                    <span><strong>{check.label}</strong><span style={{ display: 'block', color: muted, marginTop: 2, lineHeight: 1.4 }}>{check.detail}</span></span>
                  </div>
                ))}
              </div>
              <div style={{ fontSize: 10, color: muted, marginTop: 9 }}>These are editorial suggestions, not publishing restrictions. A shorter article or missing image will not prevent you from publishing.</div>
            </section>
          )}

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              onClick={() => handleSave(false)}
              disabled={saving}
              style={{
                background: 'transparent',
                color: text,
                border: `1px solid ${border}`,
                borderRadius: 10,
                padding: '14px 22px',
                fontSize: 14,
                fontWeight: 700,
                cursor: saving ? 'not-allowed' : 'pointer',
                flex: 1,
                opacity: saving ? 0.7 : 1,
              }}
            >
              📝 Save as Draft
            </button>
            {!isWriter && <button
              onClick={() => handleSave(true)}
              disabled={saving}
              style={{
                background: G.green,
                color: '#fff',
                border: 'none',
                borderRadius: 10,
                padding: '14px 22px',
                fontSize: 16,
                fontWeight: 700,
                cursor: saving ? 'not-allowed' : 'pointer',
                flex: 2,
                opacity: saving ? 0.7 : 1,
              }}
            >
              {saving ? 'Saving…' : editId ? '✅ Update & Publish' : '🚀 Publish Article Now'}
            </button>}
          </div>
        </div>
      )}

      {isAdmin && activeSection === 'editorial-insights' && (
        <section>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 8 }}>
            <div>
              <div style={{ fontSize: 19, fontWeight: 800, color: text, fontFamily: 'Georgia,serif' }}>📝 Editorial Insights</div>
              <div style={{ fontSize: 12, color: muted, marginTop: 4 }}>Short published stories for optional editorial review. Word count is an insight, not a publishing requirement.</div>
            </div>
            <button type="button" onClick={() => { shortArticleQueueLoadedAtRef.current = 0; setActiveSection('manage'); setTimeout(() => setActiveSection('editorial-insights'), 0); }} style={{ border: `1px solid ${border}`, borderRadius: 8, background: 'transparent', color: text, padding: '8px 12px', cursor: 'pointer', fontSize: 12 }}>↻ Refresh insights</button>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '14px 0', padding: 14, border: `1px solid ${border}`, borderRadius: 10, background: darkMode ? '#111925' : '#f7f9fc' }}>
            <div style={{ fontSize: 25, fontWeight: 850, color: G.green }}>{shortArticleQueue.length}</div>
            <div style={{ alignSelf: 'center', fontSize: 12, color: muted }}>published articles under 600 words</div>
          </div>
          {shortArticleQueueLoading ? (
            <div style={{ padding: 24, textAlign: 'center', color: muted }}>Checking published articles…</div>
          ) : shortArticleQueueError ? (
            <div style={{ padding: 16, color: G.red, border: `1px solid ${border}`, borderRadius: 9 }}>{shortArticleQueueError}</div>
          ) : shortArticleQueue.length === 0 ? (
            <div style={{ padding: 24, textAlign: 'center', color: muted, border: `1px solid ${border}`, borderRadius: 9 }}>No short published articles are currently listed.</div>
          ) : shortArticleQueue.map((item) => {
            const matchingPost = posts.find((post) => post.id === item.id);
            return (
              <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '12px 14px', marginBottom: 8, border: `1px solid ${border}`, borderRadius: 9, background: card, flexWrap: 'wrap' }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: text }}>{item.title}</div>
                  <div style={{ fontSize: 11, color: muted, marginTop: 4 }}>{item.category || 'News'} · {item.word_count.toLocaleString()} words · Published {item.published_at ? new Date(item.published_at).toLocaleDateString('en-NG') : 'date unavailable'}</div>
                </div>
                <button type="button" disabled={!matchingPost} onClick={() => matchingPost && handleEdit(matchingPost)} style={{ border: `1px solid ${border}`, borderRadius: 7, background: G.green + '12', color: matchingPost ? G.green : muted, padding: '7px 12px', fontSize: 11, fontWeight: 750, cursor: matchingPost ? 'pointer' : 'not-allowed' }}>Review article</button>
              </div>
            );
          })}
        </section>
      )}

      {activeSection === 'manage' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
            <div style={{ fontSize: 18, fontWeight: 700, color: text, fontFamily: 'Georgia,serif' }}>📋 Manage Articles ({visibleManagePosts.length} of {posts.length})</div>
            <button onClick={() => loadPosts(false)} style={{ background: 'none', border: `1px solid ${border}`, color: muted, borderRadius: 8, padding: '8px 16px', fontSize: 13, cursor: 'pointer' }}>
              🔄 Refresh
            </button>
          </div>
          {isAdmin && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '10px 13px', marginBottom: 14, border: `1px solid ${border}`, borderRadius: 9, background: darkMode ? '#111925' : '#f7f9fc' }}>
              <div style={{ fontSize: 12, color: muted }}>
                <strong style={{ color: text }}>Editorial insight:</strong> {shortArticleQueueLoading ? 'Checking short articles…' : `${shortArticleQueue.length} published articles under 600 words`}. Short length alone does not mean an article is defective.
                {shortArticleQueueError && <span style={{ color: G.red }}> {shortArticleQueueError}</span>}
              </div>
              <button type="button" onClick={() => setActiveSection('editorial-insights')} style={{ flexShrink: 0, border: `1px solid ${G.green}`, borderRadius: 7, background: G.green + '12', color: G.green, padding: '7px 11px', fontSize: 11, fontWeight: 750, cursor: 'pointer' }}>Open Editorial Insights →</button>
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
            <input
              type="search"
              value={articleSearch}
              onChange={(event) => setArticleSearch(event.target.value)}
              placeholder="Search by article title, category or author…"
              style={{ flex: '1 1 240px', minWidth: 180, padding: '10px 12px', borderRadius: 8, border: `1px solid ${border}`, background: card, color: text, fontSize: 13, outline: 'none' }}
            />
            <select
              value={articleStatusFilter}
              onChange={(event) => { setArticleStatusFilter(event.target.value as 'all' | 'published' | 'unpublished'); setSelectedPosts([]); }}
              aria-label="Filter articles by publication status"
              style={{ flex: '0 1 210px', minWidth: 170, padding: '10px 12px', borderRadius: 8, border: `1px solid ${border}`, background: card, color: text, fontSize: 13, cursor: 'pointer' }}
            >
              <option value="all">All articles</option>
              <option value="published">Published</option>
              <option value="unpublished">Draft / Unpublished</option>
              <option value="featured">Featured articles</option>
              <option value="breaking">Breaking news</option>
            </select>
            <select
              value={articleCategoryFilter}
              onChange={(event) => { setArticleCategoryFilter(event.target.value); setSelectedPosts([]); }}
              aria-label="Filter articles by category"
              style={{ flex: '0 1 190px', minWidth: 150, padding: '10px 12px', borderRadius: 8, border: `1px solid ${border}`, background: card, color: text, fontSize: 13, cursor: 'pointer' }}
            >
              <option value="all">All categories</option>
              {[...new Set(posts.map((post) => post.category).filter(Boolean))].sort().map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
            <select
              value={articleSort}
              onChange={(event) => setArticleSort(event.target.value as 'newest' | 'oldest' | 'most-viewed' | 'title')}
              aria-label="Sort articles"
              style={{ flex: '0 1 170px', minWidth: 145, padding: '10px 12px', borderRadius: 8, border: `1px solid ${border}`, background: card, color: text, fontSize: 13, cursor: 'pointer' }}
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="most-viewed">Most viewed</option>
              <option value="title">Title A–Z</option>
            </select>
            {(articleSearch || articleStatusFilter !== 'all' || articleCategoryFilter !== 'all' || articleSort !== 'newest') && <button onClick={() => { setArticleSearch(''); setArticleStatusFilter('all'); setArticleCategoryFilter('all'); setArticleSort('newest'); setSelectedPosts([]); }} style={{ border: `1px solid ${border}`, borderRadius: 8, background: 'transparent', color: muted, padding: '8px 12px', cursor: 'pointer', fontSize: 12 }}>Clear filters</button>}
          </div>

          {!isWriter && visibleManagePosts.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, flexWrap: 'wrap', background: card, border: `1px solid ${border}`, borderRadius: 10, padding: '10px 14px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: text, cursor: 'pointer' }}>
                <input type="checkbox" checked={visibleManagePosts.length > 0 && visibleManagePosts.every((post) => selectedPosts.includes(post.id))} onChange={toggleSelectAll} style={{ width: 16, height: 16, accentColor: G.green }} />
                {selectedPosts.length > 0 ? `${selectedPosts.length} selected` : 'Select all'}
              </label>
              {selectedPosts.length > 0 && (
                <>
                  <button onClick={() => handleBulkToggle('published', true)} style={{ fontSize: 12, padding: '6px 12px', borderRadius: 6, border: `1px solid ${G.green}`, color: G.green, background: 'none', cursor: 'pointer' }}>
                    ✅ Publish
                  </button>
                  <button onClick={() => handleBulkToggle('published', false)} style={{ fontSize: 12, padding: '6px 12px', borderRadius: 6, border: `1px solid ${muted}`, color: muted, background: 'none', cursor: 'pointer' }}>
                    🚫 Unpublish
                  </button>
                  <button onClick={() => handleBulkToggle('featured', true)} style={{ fontSize: 12, padding: '6px 12px', borderRadius: 6, border: '1px solid #A29BFE', color: '#A29BFE', background: 'none', cursor: 'pointer' }}>
                    ⭐ Feature
                  </button>
                  <button onClick={() => handleBulkToggle('featured', false)} style={{ fontSize: 12, padding: '6px 12px', borderRadius: 6, border: `1px solid ${muted}`, color: muted, background: 'none', cursor: 'pointer' }}>
                    ☆ Unfeature
                  </button>
                  <button onClick={() => handleBulkToggle('breaking', true)} style={{ fontSize: 12, padding: '6px 12px', borderRadius: 6, border: `1px solid ${G.red}`, color: G.red, background: 'none', cursor: 'pointer' }}>
                    🔴 Mark breaking
                  </button>
                  <button onClick={() => handleBulkToggle('breaking', false)} style={{ fontSize: 12, padding: '6px 12px', borderRadius: 6, border: `1px solid ${muted}`, color: muted, background: 'none', cursor: 'pointer' }}>
                    Remove breaking
                  </button>
                  <button onClick={() => handleBulkToggle('hot', true)} style={{ fontSize: 12, padding: '6px 12px', borderRadius: 6, border: `1px solid ${G.gold}`, color: G.gold, background: 'none', cursor: 'pointer' }}>
                    🔥 Mark hot
                  </button>
                  <button onClick={() => handleBulkToggle('hot', false)} style={{ fontSize: 12, padding: '6px 12px', borderRadius: 6, border: `1px solid ${muted}`, color: muted, background: 'none', cursor: 'pointer' }}>
                    Remove hot
                  </button>
                  <button onClick={handleBulkDelete} style={{ fontSize: 12, padding: '6px 12px', borderRadius: 6, border: `1px solid ${G.red}`, color: G.red, background: 'none', cursor: 'pointer' }}>
                    🗑 Delete Selected
                  </button>
                </>
              )}
            </div>
          )}

          {loading ? (
            <div style={{ textAlign: 'center', padding: 40, color: muted }}>Loading articles…</div>
          ) : visibleManagePosts.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 60, color: muted }}>
              <div style={{ fontSize: 48, marginBottom: 12 }}>📝</div>
              <div style={{ fontSize: 16, marginBottom: 8 }}>{posts.length === 0 ? 'No articles yet' : 'No articles match this filter'}</div>
              <div style={{ fontSize: 13, marginBottom: 20 }}>{posts.length === 0 ? 'Click “Write New Article” to publish your first story' : 'Try another publication status or search term.'}</div>
              {posts.length === 0 && <button onClick={() => setActiveSection('new')} style={{ background: G.green, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 24px', fontWeight: 600, cursor: 'pointer' }}>Write First Article</button>}
            </div>
          ) : (
            visibleManagePosts.map((post) => (
              <div
                key={post.id}
                style={{
                  background: card,
                  border: `1px solid ${selectedPosts.includes(post.id) ? G.green : border}`,
                  borderRadius: 10,
                  padding: 16,
                  marginBottom: 10,
                  display: 'flex',
                  gap: 12,
                  alignItems: 'flex-start',
                  flexWrap: 'wrap',
                }}
              >
                {!isWriter && <input
                  type="checkbox"
                  checked={selectedPosts.includes(post.id)}
                  onChange={() => togglePostSelect(post.id)}
                  style={{ width: 16, height: 16, accentColor: G.green, marginTop: 4, flexShrink: 0 }}
                />}
                <div style={{ width: 56, height: 56, borderRadius: 8, background: darkMode ? '#1e2535' : '#f0f4f8', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, flexShrink: 0, overflow: 'hidden' }}>
                  {post.image && post.image.startsWith('http') ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={post.image} alt="thumb" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    post.image || '📰'
                  )}
                </div>
                <div style={{ flex: 1, minWidth: 200 }}>
                  <div style={{ display: 'flex', gap: 5, marginBottom: 5, flexWrap: 'wrap' }}>
                    <span style={{ background: G.green + '22', color: G.green, fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 3 }}>{post.category}</span>
                    {post.breaking && <span style={{ background: G.red, color: '#fff', fontSize: 9, fontWeight: 700, padding: '2px 5px', borderRadius: 3 }}>BREAKING</span>}
                    {post.hot && <span style={{ background: G.gold, color: '#000', fontSize: 9, fontWeight: 700, padding: '2px 5px', borderRadius: 3 }}>🔥</span>}
                    {post.featured && <span style={{ background: '#A29BFE22', color: '#A29BFE', fontSize: 9, fontWeight: 700, padding: '2px 5px', borderRadius: 3 }}>FEATURED</span>}
                    {post.published === false && <span style={{ background: muted + '33', color: muted, fontSize: 9, fontWeight: 700, padding: '2px 5px', borderRadius: 3 }}>UNPUBLISHED</span>}
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: text, lineHeight: 1.4, marginBottom: 4, fontFamily: 'Georgia,serif' }}>{post.title}</div>
                  <div style={{ fontSize: 11, color: muted }}>
                    ✍️ {post.author} · 📅 {new Date(post.created_at).toLocaleDateString('en-NG')} · 👁 {post.views || 0} views
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                  <button onClick={() => handleEdit(post)} style={{ background: G.green + '22', color: G.green, border: `1px solid ${G.green}33`, borderRadius: 6, padding: '6px 14px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                    ✏️ Edit
                  </button>
                  {isAdmin && post.published !== false && (
                    <button onClick={() => handleShareToFacebookGroup(post)} style={{ background: '#1877F2', color: '#fff', border: 'none', borderRadius: 6, padding: '6px 12px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                      Share to Group
                    </button>
                  )}
                  {!isWriter && (deleteConfirm === post.id ? (
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button onClick={() => handleDelete(post.id)} style={{ background: G.red, color: '#fff', border: 'none', borderRadius: 6, padding: '6px 12px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                        Delete
                      </button>
                      <button onClick={() => setDeleteConfirm(null)} style={{ background: 'none', color: muted, border: `1px solid ${border}`, borderRadius: 6, padding: '6px 10px', fontSize: 12, cursor: 'pointer' }}>
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button onClick={() => setDeleteConfirm(post.id)} style={{ background: G.red + '22', color: G.red, border: `1px solid ${G.red}33`, borderRadius: 6, padding: '6px 14px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                      🗑️ Delete
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {isAdmin && activeSection === 'moderators' && (
        <div>
          <div style={{ fontSize: 18, fontWeight: 700, color: text, marginBottom: 16 }}>🛡️ Moderator Management</div>

          {isAdmin && modRequests.length > 0 && (
            <div style={{ marginBottom: 28 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: G.gold, marginBottom: 12 }}>⚠️ Pending Moderator Requests ({modRequests.length})</div>
              {modRequests.map((req) => (
                <div key={req.id} style={{ background: card, border: `1px solid ${G.gold}`, borderRadius: 10, padding: 14, marginBottom: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: text }}>👤 {req.username}</div>
                    <div style={{ fontSize: 12, color: muted }}>{req.email} · Requested {new Date(req.requested_at).toLocaleString()}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      onClick={async () => {
                        await saveModerators([...moderators, req.email]);
                        await supabase.from('mod_requests').delete().eq('id', req.id);
                        setModRequests((r) => r.filter((x) => x.id !== req.id));
                        showToast(`${req.username} is now a moderator! 🛡️`);
                      }}
                      style={{ background: G.green, color: '#fff', border: 'none', borderRadius: 8, padding: '8px 18px', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
                    >
                      ✅ Approve
                    </button>
                    <button
                      onClick={async () => {
                        await supabase.from('mod_requests').delete().eq('id', req.id);
                        setModRequests((r) => r.filter((x) => x.id !== req.id));
                        showToast('Request declined.');
                      }}
                      style={{ background: G.red, color: '#fff', border: 'none', borderRadius: 8, padding: '8px 18px', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
                    >
                      ❌ Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div style={{ marginBottom: 28 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: text, marginBottom: 12 }}>➕ Add Moderator by Email</div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <input type="email" placeholder="Enter user email address…" value={addEmail} onChange={(e) => setAddEmail(e.target.value)} style={{ ...inp, flex: 1, margin: 0, minWidth: 200 }} />
              <button
                onClick={() => {
                  if (!addEmail || !addEmail.includes('@')) {
                    showToast('Enter a valid email');
                    return;
                  }
                  if (addEmail === userEmail) {
                    showToast("You're already the admin!");
                    return;
                  }
                  if (moderators.includes(addEmail)) {
                    showToast('Already a moderator');
                    return;
                  }
                  saveModerators([...moderators, addEmail]);
                  setAddEmail('');
                  showToast(`${addEmail} added as moderator! 🛡️`);
                }}
                style={{ background: G.green, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 20px', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}
              >
                + Add
              </button>
            </div>
          </div>

          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: text, marginBottom: 12 }}>🛡️ Active Moderators ({moderators.length})</div>
            {moderators.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 40, color: muted }}>No moderators yet. Add one above{isAdmin ? ' or approve a request' : ''}.</div>
            ) : (
              moderators.map((email) => (
                <div key={email} style={{ background: card, border: `1px solid ${border}`, borderRadius: 10, padding: 14, marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'linear-gradient(135deg,#6366f1,#4338ca)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 18 }}>🛡️</div>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 600, color: text }}>{email}</div>
                      <div style={{ fontSize: 11, color: muted }}>Moderator · Can approve posts, manage forum &amp; jobs</div>
                    </div>
                  </div>
                  {isAdmin && (
                    <button
                      onClick={() => {
                        saveModerators(moderators.filter((m) => m !== email));
                        showToast('Moderator removed.');
                      }}
                      style={{ background: G.red + '22', border: `1px solid ${G.red}`, color: G.red, borderRadius: 8, padding: '6px 16px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {canModerate && activeSection === 'reports' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
            <div>
              <div style={{ fontSize: 18, fontWeight: 700, color: text }}>🚩 Reported Content</div>
              <div style={{ fontSize: 12, color: muted, marginTop: 4 }}>{reports.length} pending report(s)</div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button onClick={loadReports} disabled={loadingReports} style={{ background: 'none', color: text, border: `1px solid ${border}`, borderRadius: 8, padding: '8px 12px', cursor: loadingReports ? 'not-allowed' : 'pointer' }}>
                ↻ Refresh
              </button>
              <button onClick={exportReports} disabled={filteredReports.length === 0} style={{ background: G.green, color: '#fff', border: 'none', borderRadius: 8, padding: '8px 12px', fontWeight: 700, cursor: filteredReports.length === 0 ? 'not-allowed' : 'pointer', opacity: filteredReports.length === 0 ? 0.5 : 1 }}>
                ↓ Export CSV
              </button>
            </div>
          </div>
          <input
            type="search"
            value={reportSearch}
            onChange={(event) => setReportSearch(event.target.value)}
            placeholder="Search reason, reporter, thread title or content type…"
            style={{ ...inp, marginBottom: 16 }}
          />
          {loadingReports ? (
            <div style={{ textAlign: 'center', padding: 40, color: muted }}>⏳ Loading reports…</div>
          ) : reports.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 60, color: muted }}>
              <div style={{ fontSize: 48, marginBottom: 12 }}>✅</div>
              <div style={{ fontSize: 16 }}>No reports to review.</div>
            </div>
          ) : (
            filteredReports.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 32, color: muted }}>No reports match your search.</div>
            ) : filteredReports.map((report) => {
              const thread = forumThreads.find((t) => t.id === report.thread_id);
              return (
                <div key={report.id} style={{ background: card, border: `1px solid ${G.red}`, borderRadius: 10, padding: 16, marginBottom: 12 }}>
                  <div style={{ display: 'flex', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
                    <span style={{ background: G.red + '22', color: G.red, fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 3 }}>
                      {report.target_type === 'thread' ? 'THREAD' : 'REPLY'}
                    </span>
                    <span style={{ background: G.gold + '22', color: G.gold, fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 3 }}>{report.reason}</span>
                  </div>
                  <div style={{ fontSize: 13, color: text, marginBottom: 6 }}>Thread: {thread ? thread.title : `#${report.thread_id}`}</div>
                  <div style={{ fontSize: 11, color: muted, marginBottom: 12 }}>
                    Reported by {report.reported_by} · {new Date(report.created_at).toLocaleString()}
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button onClick={() => handleDeleteReported(report)} style={{ background: G.red, color: '#fff', border: 'none', borderRadius: 8, padding: '9px 20px', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                      🗑 Delete {report.target_type === 'thread' ? 'Thread' : 'Reply'}
                    </button>
                    <button onClick={() => handleResolveReport(report.id)} style={{ background: G.green, color: '#fff', border: 'none', borderRadius: 8, padding: '9px 20px', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                      ✅ Dismiss
                    </button>
                    {report.target_type === 'thread' && thread?.author_email && (
                      <button
                        onClick={() => handleBanFromReport(thread.author_email ?? undefined)}
                        style={{ background: 'none', color: G.red, border: `1px solid ${G.red}`, borderRadius: 8, padding: '9px 20px', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
                      >
                        🚫 Ban {thread.author}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {(isAdmin || isEditor) && activeSection === 'editorial-workflow' && <EditorialWorkflowDashboard onNavigate={setActiveSection} />}
      {(isAdmin || isEditor || isWriter) && activeSection === 'assignments' && <EditorialAssignmentPanel />}
      {(isAdmin || isEditor) && activeSection === 'story-tips' && <StorySubmissionsPanel />}
      {isAdmin && activeSection === 'ai-newsroom' && <AINewsroomMonitor />}
      {isAdmin && activeSection === 'breaking' && <BreakingNewsManager />}
      {isAdmin && activeSection === 'jobs' && <JobsScholarshipsManager />}
      {canModerate && activeSection === 'forum' && <ForumManager />}
      {isAdmin && activeSection === 'trends' && <TrendManagerPanel />}
      {isAdmin && activeSection === 'dataplans' && <DataPlansManagerPanel />}
      {isAdmin && activeSection === 'fuel' && <FuelPriceManagerPanel />}
      {isAdmin && activeSection === 'social' && <SocialLinksManagerPanel />}
      {isAdmin && activeSection === 'products' && <ProductsResourcesHub />}
      {isAdmin && activeSection === 'fixtures' && <FixturesManagerPanel />}
      {isAdmin && activeSection === 'polls' && <PollAnalyticsPanel />}
      {isAdmin && activeSection === 'team' && <EditorialTeamPanel />}
      {isAdmin && activeSection === 'authors' && <AuthorProfilesPanel />}
      {isAdmin && activeSection === 'users' && <UserManagementPanel />}
      {isAdmin && activeSection === 'tools' && <AdminToolsHub isAdmin={isAdmin} />}
      {isAdmin && activeSection === 'sitemap' && <SitemapPanel />}
      {isAdmin && facebookGroupDraft && (
        <div role="dialog" aria-modal="true" aria-label="Share article to Facebook Group" style={{ position: 'fixed', inset: 0, zIndex: 10000, background: 'rgba(0,0,0,0.68)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div style={{ width: '100%', maxWidth: 620, maxHeight: '90vh', overflowY: 'auto', background: card, color: text, border: '1px solid ' + border, borderRadius: 14, padding: 20, boxShadow: '0 20px 60px rgba(0,0,0,0.35)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 8 }}>
              <div style={{ fontSize: 18, fontWeight: 700 }}>Share to NaijaToday Facebook Group</div>
              <button onClick={() => setFacebookGroupDraft(null)} aria-label="Close" style={{ border: 'none', background: 'transparent', color: muted, fontSize: 24, cursor: 'pointer' }}>×</button>
            </div>
            <div style={{ fontSize: 13, color: muted, marginBottom: 12 }}>Your post is ready below. Copy it, open the group, then paste it into a new group post.</div>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>{facebookGroupDraft.title}</div>
            <textarea id="facebook-group-post-draft" readOnly value={facebookGroupDraft.text} style={{ width: '100%', minHeight: 190, resize: 'vertical', boxSizing: 'border-box', padding: 12, borderRadius: 8, border: '1px solid ' + border, background: darkMode ? '#111520' : '#f5f7fa', color: text, fontSize: 13, lineHeight: 1.5 }} />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
              <button onClick={copyFacebookGroupDraft} style={{ background: G.green, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 16px', fontWeight: 700, cursor: 'pointer' }}>Copy post text</button>
              <button onClick={() => window.open('https://web.facebook.com/groups/1727223841621859', '_blank', 'noopener,noreferrer')} style={{ background: '#1877F2', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 16px', fontWeight: 700, cursor: 'pointer' }}>Open Facebook Group</button>
              <button onClick={() => setFacebookGroupDraft(null)} style={{ background: 'transparent', color: muted, border: '1px solid ' + border, borderRadius: 8, padding: '10px 16px', cursor: 'pointer' }}>Close</button>
            </div>
          </div>
        </div>
      )}
        </main>
      </div>
      <style jsx>{`
        .admin-hybrid-content { min-width: 0; width: 100%; }
        .admin-hybrid-layout {
          display: grid;
          grid-template-columns: minmax(220px, 260px) minmax(0, 1fr);
          gap: 20px;
          align-items: start;
        }
        .admin-hybrid-layout.is-collapsed {
          grid-template-columns: 76px minmax(0, 1fr);
        }
        @media (max-width: 760px) {
          .admin-workspace-shell { padding: 12px 10px !important; }
          .admin-hybrid-layout,
          .admin-hybrid-layout.is-collapsed {
            grid-template-columns: minmax(0, 1fr);
            gap: 12px;
          }
          .admin-hybrid-content { min-width: 0; overflow-x: clip; }
          .admin-hybrid-content > * { max-width: 100%; min-width: 0; }
          .admin-hybrid-content table { display: block; width: 100%; max-width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch; }
          .admin-hybrid-content input, .admin-hybrid-content select, .admin-hybrid-content textarea { max-width: 100%; }
          .admin-hybrid-content button { max-width: 100%; }
          .admin-workspace-meta { width: 100%; }
          .admin-workspace-meta > div { max-width: 100%; }
        }
      `}</style>
    </div>
  );
}
