const app = document.querySelector("#app");
let manifest, selectedDomain = "", selectedYear = "", chunkCache = new Map();
const escapeHtml = (value = "") => String(value).replace(/[&<>'"]/g, (char) => ({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;","\"":"&quot;"}[char]));
const readJson = (path) => fetch(path).then((response) => { if (!response.ok) throw new Error(path); return response.json(); });

function shell(content) {
  app.innerHTML = `<section class="hero"><p class="eyebrow">Вся база вопросов</p><h1>От области знания<br>к времени и факту.</h1><p>Статический каталог ЧГК: все данные загружаются прямо в браузере.</p><div class="summary">${manifest.fact_count.toLocaleString("ru-RU")} фактов · ${manifest.domains.length} областей</div></section>${content}`;
}

function graphPanel() {
  const groups = manifest.groups.filter((group) => !selectedDomain || group.domain === selectedDomain);
  const years = new Map();
  groups.forEach((group) => years.set(group.year, (years.get(group.year) || 0) + group.count));
  return `<section id="graph" class="panel"><div class="section-heading"><div><p class="eyebrow">Карта</p><h2>Область → год → факты</h2></div><button id="reset">Сбросить выбор</button></div><div class="domains">${manifest.domains.map((domain) => `<button class="node ${selectedDomain === domain.name ? "active" : ""}" data-domain="${escapeHtml(domain.name)}"><b>${escapeHtml(domain.name)}</b><span>${domain.count.toLocaleString("ru-RU")}</span></button>`).join("")}</div><div class="years">${[...years.entries()].sort((a,b) => b[1]-a[1]).slice(0,48).map(([year,count]) => `<button class="year ${selectedYear === year ? "active" : ""}" data-year="${escapeHtml(year)}">${escapeHtml(year)}<span>${count.toLocaleString("ru-RU")}</span></button>`).join("")}</div></section>`;
}

async function loadChunk(chunk) {
  if (!chunkCache.has(chunk)) chunkCache.set(chunk, readJson(`data/${chunk}`));
  return chunkCache.get(chunk);
}

async function loadRecords(query = "") {
  const groups = manifest.groups.filter((group) => (!selectedDomain || group.domain === selectedDomain) && (!selectedYear || group.year === selectedYear));
  const records = [];
  const needle = query.toLocaleLowerCase();
  for (const group of groups) {
    for (const chunk of group.chunks) {
      const batch = await loadChunk(chunk);
      records.push(...batch.filter((item) => !needle || `${item.question} ${item.answer} ${item.explanation || ""}`.toLocaleLowerCase().includes(needle)));
      if (!needle && records.length >= 60) return { records: records.slice(0, 60), total: groups.reduce((sum, item) => sum + item.count, 0), partial: true };
    }
  }
  return { records, total: records.length, partial: false };
}

function factCard(fact) { return `<article class="fact-card"><p class="eyebrow">${escapeHtml(fact.domain)} · ${escapeHtml(fact.year)}</p><h3><a href="#/fact/${encodeURIComponent(fact.id)}">${escapeHtml(fact.question)}</a></h3><p class="answer">${escapeHtml(fact.answer)}</p><a class="detail" href="#/fact/${encodeURIComponent(fact.id)}">Открыть факт</a></article>`; }

async function renderHome() {
  shell(`${graphPanel()}<section id="facts" class="panel"><div class="section-heading"><div><p class="eyebrow">Каталог</p><h2 id="facts-title">Факты</h2></div><label class="search"><span>Поиск по всей базе</span><input id="search" placeholder="Слово из вопроса или ответа"></label></div><p id="result-count" class="muted">Загрузка…</p><div id="fact-list" class="fact-list"></div></section><section id="about" class="method panel"><p class="eyebrow">Прозрачность</p><p>${escapeHtml(manifest.methodology)}</p></section>`);
  document.querySelectorAll("[data-domain]").forEach((button) => button.onclick = () => { selectedDomain = button.dataset.domain; selectedYear = ""; location.hash = "#/graph"; renderHome(); });
  document.querySelectorAll("[data-year]").forEach((button) => button.onclick = () => { selectedYear = button.dataset.year; location.hash = "#/facts"; renderHome(); });
  document.querySelector("#reset").onclick = () => { selectedDomain = ""; selectedYear = ""; renderHome(); };
  const results = document.querySelector("#fact-list"), count = document.querySelector("#result-count");
  async function show(query = "") { count.textContent = query ? "Поиск по JSON-файлам…" : "Загрузка выбранного раздела…"; const result = await loadRecords(query); count.textContent = result.partial ? `${result.total.toLocaleString("ru-RU")} в разделе · показаны первые 60` : `${result.total.toLocaleString("ru-RU")} найдено`; results.innerHTML = result.records.map(factCard).join("") || "<p>Ничего не найдено.</p>"; }
  document.querySelector("#search").onchange = (event) => show(event.target.value.trim());
  show();
}

async function renderFact(id) {
  const prefix = id.slice(3, 5);
  const lookup = await readJson(`data/lookup/${prefix}.json`);
  const path = lookup[id];
  if (!path) throw new Error("Факт не найден");
  const fact = (await readJson(`data/${path}`)).find((item) => item.id === id);
  if (!fact) throw new Error("Факт не найден");
  const sources = fact.source_urls.map((url) => `<li><a href="${escapeHtml(url)}" rel="noreferrer" target="_blank">Источник</a></li>`).join("") || "<li>Не указаны</li>";
  app.innerHTML = `<article class="fact-page"><a class="back" href="#/">К графу знаний</a><p class="eyebrow">${escapeHtml(fact.domain)} · ${escapeHtml(fact.year)}</p><h1>${escapeHtml(fact.question)}</h1><section><h2>Ответ</h2><p>${escapeHtml(fact.answer)}</p></section>${fact.explanation ? `<section><h2>Пояснение</h2><p>${escapeHtml(fact.explanation)}</p></section>` : ""}<section><h2>Источники</h2><ul>${sources}</ul></section><p class="identifier">${escapeHtml(fact.id)}</p></article>`;
}

async function route() { try { const match = location.hash.match(/^#\/fact\/(.+)$/); if (match) await renderFact(decodeURIComponent(match[1])); else await renderHome(); } catch (error) { app.innerHTML = `<p class="loading">Не удалось загрузить данные: ${escapeHtml(error.message)}</p>`; } }
readJson("data/manifest.json").then((data) => { manifest = data; window.addEventListener("hashchange", route); route(); });
