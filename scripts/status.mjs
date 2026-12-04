// Progress report: status.json → STATUS.md + the "מצב הבנייה" block on the download page (+ optional ntfy push).
//   node scripts/status.mjs            regenerate STATUS.md and public/download/index.html
//   node scripts/status.mjs --ntfy     …and send a push to the family ntfy channel
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const data = JSON.parse(readFileSync(root + 'status.json', 'utf8'));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const when = new Date(data.updated);
const il = when.toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', dateStyle: 'short', timeStyle: 'short' });

// ---------------------------------------------------------------- STATUS.md
const md = `<div dir="rtl">

# בית המשחקים – מצב הפרויקט

**עדכון אחרון:** ${il} (שעון ישראל) · **גרסה:** ${data.version}

${data.summary}

## מה הסתיים
${data.done.map((d) => `- ${d}`).join('\n')}

## המשחקים (${data.games.length})
| # | משחק | מה עושים | מצב |
|---|---|---|---|
${data.games.map((g, i) => `| ${i + 1} | ${g.title} | ${g.line} | ${g.state} |`).join('\n')}

## בדיקות
${data.tests.map((t) => `- ${t}`).join('\n')}

## מה הלאה
${data.next.map((d) => `- ${d}`).join('\n')}

## קישורים
- דף ההורדות: https://israelb014.github.io/beit-hamischakim/download/
- משחק בדפדפן: https://israelb014.github.io/beit-hamischakim/
- כל הגרסאות: https://github.com/israelb014/beit-hamischakim/releases

</div>
`;
writeFileSync(root + 'STATUS.md', md);

// ---------------------------------------------------------------- download page block
const block = `
      <h3>${esc(data.headline)}</h3>
      <div class="when">עדכון אחרון: ${esc(il)} · גרסה ${esc(data.version)}</div>
      <div class="cols">
        <div><b>מה הסתיים</b><ul>${data.done.map((d) => `<li>${esc(d)}</li>`).join('')}</ul></div>
        <div><b>בדיקות</b><ul>${data.tests.map((d) => `<li>${esc(d)}</li>`).join('')}</ul><b>מה הלאה</b><ul>${data.next.map((d) => `<li>${esc(d)}</li>`).join('')}</ul></div>
      </div>
      <b>המשחקים (${data.games.length})</b>
      <ul class="games">${data.games.map((g) => `<li><b>${esc(g.title)}</b> – ${esc(g.line)}</li>`).join('')}</ul>
`;
const pagePath = root + 'public/download/index.html';
const page = readFileSync(pagePath, 'utf8');
writeFileSync(pagePath, page.replace(/<!--STATUS-->[\s\S]*?<!--\/STATUS-->/, `<!--STATUS-->${block}<!--/STATUS-->`));
console.log('STATUS.md + download page updated');

// ---------------------------------------------------------------- ntfy
if (process.argv.includes('--ntfy')) {
  const topic = process.env.NTFY_TOPIC || 'ib-epic-96f112d2';
  const body = {
    topic,
    title: `בית המשחקים – ${data.headline}`,
    message: `${data.summary}\n\nמשחקים: ${data.games.length} · גרסה ${data.version}\n${data.tests[0] || ''}\nהלאה: ${data.next[0] || ''}`,
    tags: ['video_game'],
    click: 'https://israelb014.github.io/beit-hamischakim/download/',
  };
  const res = await fetch('https://ntfy.sh/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  console.log('ntfy:', res.status);
}
