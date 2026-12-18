import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/article/how-to-apply-for-nelfund-student-loan-in-2026-complete-step-by-step-guide-74110b",
        destination: "/article/education/how-to-apply-for-the-nelfund-student-loan-a-guide-for-nigerian-students-74110b",
        permanent: true,
      },
      {
        source: "/article/federal-government-recruitment-portals-in-nigeria-verified-official-list-2026-729de0",
        destination: "/article/jobs/how-to-verify-federal-government-recruitment-in-nigeria-and-avoid-fake-job-links-729de0",
        permanent: true,
      },
      {
        source: "/article/why-your-nin-matters-more-than-ever-in-2026-and-what-happens-if-you-still-dont-h-5527d2",
        destination: "/article/business/why-your-nin-matters-more-than-ever-in-2026-and-what-happens-if-you-still-dont-h-5527d2",
        permanent: true,
      },
      {
        source: "/article/federal-government-recruitment-in-nigeria-how-the-process-actually-works-92595b",
        destination: "/article/jobs/federal-government-recruitment-in-nigeria-how-the-process-actually-works-92595b",
        permanent: true,
      },
      {
        source: "/article/how-how-to-check-waec-result-2026-complete-step-by-step-guide-c29b19",
        destination: "/article/education/how-to-check-waec-result-2026-complete-step-by-step-guide-c29b19",
        permanent: true,
      },
      {
        source: "/article/the-owambe-economy-how-nigerian-parties-quietly-became-big-business-4ad4bb",
        destination: "/article/business/the-owambe-economy-how-nigerian-celebrations-support-small-businesses-4ad4bb",
        permanent: true,
      },
      {
        source: "/nigeria-inflation-rate-may-2026-food-prices",
        destination: "/article/lifestyle/nigerias-inflation-rises-to-1593-in-may-but-your-market-bag-still-feels-lighter-0f36bc",
        permanent: true,
      },
      {
        source: "/article/how-to-link-bvn-to-nin-in-2026-fix-a-restricted-account-fast-4e3945",
        destination: "/article/technology/bvn-and-nin-in-nigeria-what-the-cbn-rules-mean-for-bank-accounts-in-2026-4e3945",
        permanent: true,
      },
      {
        source: "/article/why-more-young-nigerians-are-choosing-a-simpler-lifestyle-in-2026-eb2b06",
        destination: "/article/lifestyle/why-more-young-nigerians-are-choosing-a-simpler-lifestyle-in-2026-eb2b06",
        permanent: true,
      },
      {
        source: "/article/iwobi-at-100-the-eagle-who-chose-nigeria-and-never-looked-back-a6aabc",
        destination: "/article/sports/iwobi-at-100-the-eagle-who-chose-nigeria-and-never-looked-back-a6aabc",
        permanent: true,
      },
      {
        source: "/article/jobs/who-2026-internship-programme-complete-guide-for-nigerian-applicants-category-jo-a53dfb",
        destination: "/article/jobs/who-internship-programme-eligibility-and-how-nigerian-applicants-can-apply-237103",
        permanent: true,
      },
      {
        source: "/article/sports/spain-storm-into-the-world-cup-final-how-they-silenced-france-and-who-they-face--ecd5f4",
        destination: "/article/sports/spain-beat-france-20-in-2026-world-cup-semi-final-before-winning-the-tournament-27a2bb",
        permanent: true,
      },
      {
        source: "/article/scholarships/top-15-fully-funded-scholarships-nigerian-students-should-target-in-2026-11175f",
        destination: "/article/education/scholarships-for-nigerian-students-3-verified-opportunities-for-december-2026-an-29604f",
        permanent: true,
      },
      {
        source: "/article/jobs/the-complete-2026-guide-to-changing-your-state-of-service-7788f7",
        destination: "/article/jobs/nysc-redeployment-in-nigeria-official-grounds-timing-and-application-process-4118c3",
        permanent: true,
      },
      {
        source: "/article/how-to-avoid-real-estate-fraud-in-nigeria-even-celebrities-get-caught-out-4742e2",
        destination: "/article/business/how-to-avoid-real-estate-fraud-in-nigeria-what-buyers-should-verify-c929d4",
        permanent: true,
      },
      {
        source: "/article/business/how-to-avoid-real-estate-fraud-in-nigeria-even-celebrities-get-caught-out-4742e2",
        destination: "/article/business/how-to-avoid-real-estate-fraud-in-nigeria-what-buyers-should-verify-c929d4",
        permanent: true,
      },
      {
        source: "/article/sports/why-the-super-eagles-are-not-at-the-2026-world-cup-and-what-it-means-for-nigeria-349250",
        destination: "/article/sports/why-nigeria-missed-the-2026-fifa-world-cup-super-eagles-qualifying-campaign-explained-e0bd0b",
        permanent: true,
      },
      {
        source: "/article/forum/10-things-nigerians-do-abroad-that-they-would-never-do-back-home-9dac17",
        destination: "/article/lifestyle/10-things-nigerians-do-abroad-that-they-would-never-do-back-home-569c64",
        permanent: true,
      },
      {
        source: "/article/business/remote-work-in-nigeria-how-fresh-graduates-can-land-global-jobs-from-home-830d91",
        destination: "/article/jobs/how-to-get-a-remote-job-from-nigeria-with-no-prior-experience-1179e8",
        permanent: true,
      },
      {
        source: "/article/jobs/top-graduate-trainee-programmes-in-nigeria-and-how-to-get-in-04b63a",
        destination: "/article/jobs/22-graduate-trainee-programmes-in-12-weeks-what-nigerias-2027-hiring-season-is-telling-nigerians-2027-a7ea09",
        permanent: true,
      },
      {
        source: "/article/lifestyle/japa-or-stay-the-honest-truth-nobody-is-telling-you-in-2026-1a8946",
        destination: "/article/lifestyle/japa-or-stay-making-sense-of-nigerias-career-crossroads-in-2026-bcb024",
        permanent: true,
      },
      {
        source: "/article/jobs/10-side-hustles-that-can-actually-pay-your-bills-in-nigeria-right-now-even-if-yo-9ef734",
        destination: "/article/business/7-side-hustles-nigerians-can-explore-in-2026-6da19f",
        permanent: true,
      },
      {
        source: "/article/business/10-legit-side-hustles-for-nigerians-in-2026-that-actually-pay-ea02e6",
        destination: "/article/business/7-side-hustles-nigerians-can-explore-in-2026-6da19f",
        permanent: true,
      },
      {
        source: "/article/politics/2027-presidency-why-opposition-coalition-is-withholding-consensus-candidates-ide-d4e335",
        destination: "/article/politics/baba-ahmed-says-opposition-summit-focused-on-unity-not-choosing-2027-candidate-409c07",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
