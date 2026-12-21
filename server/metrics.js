export function allowsMeasurement(request) {
  return request.headers.get("DNT") !== "1" && request.headers.get("Sec-GPC") !== "1";
}
export async function countPublicRequest(request, db) {
  if (!allowsMeasurement(request)) return;
  // Ignore declared crawler products such as CloudflareBrowserRenderingCrawler/1.0.
  const agent = request.headers.get("User-Agent") || "";
  if (/(?:bot|crawler|spider)\/\d/i.test(agent)) return;
  const url = new URL(request.url),
    path = url.pathname;
  const events = { "/pilot": "pilot_offer", "/pair": "pair_page", "/standup.pdf": "standup_card", "/weekly": "weekly_page", "/feed.xml": "rss_request", "/brain-gym-source.zip": "source_download" };
  const event =
    events[path] ||
    (/^\/cases\/l(?:[1-9]|1[0-2])$/.test(path) ? "case_page" : null) ||
    (path === "/" && /^l(?:[1-9]|1[0-2])$/.test(url.searchParams.get("case") || "") ? "enter_room" : null);
  if (!event) return;
  const day = new Date().toISOString().slice(0, 10);
  await db
    .prepare(
      "INSERT INTO public_counts (day,event,requests) VALUES (?,?,1) ON CONFLICT(day,event) DO UPDATE SET requests=requests+1",
    )
    .bind(day, event)
    .run();
}

// A completed main lesson is immutable. Each account contributes at most once to each total.
export async function participationTotals(db) {
  const row = await db.prepare(`
    WITH observed AS (
      SELECT uid, json_extract(payload, '$.measuredLessonDay') AS day
      FROM attempts WHERE json_extract(payload, '$.measuredLessonDay') IS NOT NULL
    ), first_days AS (
      SELECT uid, MIN(day) AS first_day FROM observed GROUP BY uid
    ), outcomes AS (
      SELECT first_day, EXISTS (
        SELECT 1 FROM observed
        WHERE observed.uid = first_days.uid
          AND day > first_day AND day <= date(first_day, '+7 days')
      ) AS returned
      FROM first_days
    )
    SELECT COUNT(*) AS first_completed_accounts,
      COUNT(*) FILTER (WHERE returned) AS returned_within_7_days,
      COUNT(*) FILTER (WHERE first_day < date('now', '-7 days')) AS fully_observed_accounts,
      COUNT(*) FILTER (WHERE returned AND first_day < date('now', '-7 days')) AS fully_observed_returners
    FROM outcomes
  `).bind().first();
  const guestReports = await db.prepare(`
    SELECT COUNT(*) AS submissions,
      COUNT(*) FILTER (WHERE response='again') AS would_try_another,
      COUNT(*) FILTER (WHERE response='unsure') AS unsure,
      COUNT(*) FILTER (WHERE response='no') AS would_not_try_another
    FROM guest_feedback
  `).bind().first();
  return { scope: "signed_in_main_lessons_since_measurement_started", day_boundary: "UTC", ...row,
    voluntary_guest_reports: guestReports };
}
