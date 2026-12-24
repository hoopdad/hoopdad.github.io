const { test, expect } = require('@playwright/test');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');

const topicKeys = ['agents', 'ai-engineering', 'tokenomics', 'cloud', 'data'];
// Expected counts come from the Markdown copies on disk, so new posts need no test changes
// and a post missing from the archive or search index is still caught.
const publishedUrls = async () => {
  const site = path.resolve(__dirname, '..', '_site');
  const files = (await fs.readdir(site, { recursive: true })).map((file) => file.replaceAll('\\', '/'));
  const copies = files.filter((file) => /^[^/]+\/\d{4}\/\d{2}\/\d{2}\/[^/]+\.md$/.test(file));
  const listed = await Promise.all(copies.map(async (file) => {
    const [, header] = (await fs.readFile(path.join(site, file), 'utf8')).split(/^---$/m);
    return !/^unlisted: true$/m.test(header);
  }));
  const urls = copies.filter((_, index) => listed[index]).map((file) => `/${file.replace(/\.md$/, '.html')}`).sort();
  expect(urls.length).toBeGreaterThan(0);
  return urls;
};
const topicCount = async (request, topic) => {
  const posts = await (await request.get('/search.json')).json();
  const count = posts.filter((post) => post.topic === topic || post.tags.includes(topic)).length;
  expect(count).toBeGreaterThan(0);
  return count;
};
const screenshot = async (page, testInfo, name, fullPage = false) => {
  const directory = process.env.BLOG_SCREENSHOTS || testInfo.outputDir;
  await fs.mkdir(directory, { recursive: true });
  await page.screenshot({ path: path.join(directory, `${testInfo.project.name}-${name}.png`), fullPage });
};
const noOverflow = async (page) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
};
const openNavigation = async (page) => {
  const menu = page.getByRole('button', { name: 'Menu' });
  if (await menu.isVisible()) await menu.click();
};

test('curated home, topic hierarchy, and accessible navigation', async ({ page, request }, testInfo) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Building agents');
  await expect(page.locator('.topic-card')).toHaveCount(3);
  await expect(page.locator('.series-card')).toHaveCount(3);
  await expect(page.locator('.article-card')).toHaveCount(6);
  await expect(page.locator('.foundations')).toContainText('Cloud Architecture');
  await expect(page.locator('.foundations')).toContainText('Data Engineering');
  await page.evaluate(() => document.fonts.ready);
  await noOverflow(page);
  await screenshot(page, testInfo, 'home', true);
  await screenshot(page, testInfo, 'home-top');
  await openNavigation(page);
  const nav = page.getByRole('navigation', { name: 'Primary', exact: true });
  await nav.getByRole('link', { name: 'Agents', exact: true }).click();
  await expect(page).toHaveURL(/\/topics\/agents\/$/);
  await expect(page.locator('.article-grid')).toContainText('Continuous Learning with Agent Communication Skills');
  await expect(page.locator('.article-grid')).toContainText('Token Efficiency Lessons From Loop Engineering Part 4');
  await screenshot(page, testInfo, 'agents');
  await openNavigation(page);
  await page.locator('.more-topics summary').click();
  await page.getByRole('link', { name: 'Cloud Architecture', exact: true }).first().click();
  await expect(page).toHaveURL(/\/topics\/cloud\/$/);
  await expect(page.locator('.article-card')).toHaveCount(await topicCount(request, 'cloud'));
  await noOverflow(page);
  expect(errors).toEqual([]);
});

test('full-text search, topic filters, empty results, and deep links', async ({ page, request }, testInfo) => {
  await page.goto('/search/?q=loop%20engineering');
  await expect(page.locator('#search-status')).toContainText('articles found');
  await expect(page.locator('#search-results')).toContainText('Token Efficiency Lessons From Loop Engineering Part 1');
  await page.locator('#search-input').fill('private');
  await page.locator('#search-topic').selectOption('cloud');
  await expect(page.locator('#search-status')).toContainText('found');
  await expect(page.locator('#search-results .article-card')).not.toHaveCount(0);
  await expect(page.locator('#search-results .topic-label').first()).toHaveText('Cloud Architecture');
  await screenshot(page, testInfo, 'search');
  await page.locator('#search-input').fill('zzzznoarticle');
  await expect(page.locator('#search-status')).toContainText('No articles found');
  await expect(page.locator('#search-results .article-card')).toHaveCount(0);
  await page.locator('#search-input').fill('');
  await page.locator('#search-topic').selectOption('data');
  const dataPosts = await topicCount(request, 'data');
  await expect(page.locator('#search-results .article-card')).toHaveCount(dataPosts);
  await page.reload();
  await expect(page.locator('#search-results .article-card')).toHaveCount(dataPosts);
  await noOverflow(page);
});

test('ordered series, reading navigation, table of contents, and feedback', async ({ page }, testInfo) => {
  await page.goto('/series/token-efficiency/');
  await expect(page.locator('.chapter-list li')).toHaveCount(3);
  await page.getByRole('link', { name: 'Start with part one' }).click();
  await expect(page).toHaveURL(/\/tokenomics\/2026\/05\/27\/token-efficiency-part1\.html$/);
  await expect(page.locator('.series-banner')).toContainText('Part 1 of 3');
  await expect(page.locator('.reading-toc')).toBeVisible();
  if (testInfo.project.name === 'mobile') await page.locator('.reading-toc summary').click();
  await expect(page.locator('#article-toc a').first()).toBeVisible();
  await screenshot(page, testInfo, 'article');
  await page.locator('#article-toc a').first().click();
  await expect(page).toHaveURL(/\.html#/);
  await screenshot(page, testInfo, 'article-reading');
  await expect(page.locator('.post-feedback a[href*="discussions/new"]')).toHaveCount(3);
  await page.getByRole('navigation', { name: 'Series chapters' }).getByRole('link', { name: 'Next chapter' }).click();
  await expect(page.locator('.series-banner')).toContainText('Part 2 of 3');
  await expect(page.getByRole('navigation', { name: 'Series chapters' }).getByRole('link', { name: 'Previous chapter' })).toBeVisible();
  await noOverflow(page);
});

test('theme preference persists between pages and keyboard menu closes', async ({ page }, testInfo) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Switch to dark mode' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-bs-theme', 'dark');
  await screenshot(page, testInfo, 'dark-home');
  await page.goto('/archive/');
  await expect(page.locator('html')).toHaveAttribute('data-bs-theme', 'dark');
  await expect(page.locator('.archive-row')).toHaveCount((await publishedUrls()).length);
  await noOverflow(page);
  await page.getByRole('button', { name: 'Switch to light mode' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-bs-theme', 'light');
  await openNavigation(page);
  await page.locator('.more-topics summary').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.more-topics')).not.toHaveAttribute('open', '');
  if (testInfo.project.name === 'mobile') {
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false');
  }
});

test('all original articles, topic hubs, internal discovery links, and feed resolve', async ({ page, request }) => {
  const indexResponse = await request.get('/search.json');
  expect(indexResponse.ok()).toBe(true);
  const posts = await indexResponse.json();
  expect(posts.map((post) => post.url).sort()).toEqual(await publishedUrls());
  for (const post of posts) {
    expect(topicKeys).toContain(post.topic);
    const response = await request.get(post.url);
    expect(response.ok(), post.url).toBe(true);
    expect(await response.text(), post.url).toContain('class="reading-page"');
    await page.goto(post.url);
    await noOverflow(page);
  }
  for (const topic of topicKeys) {
    await page.goto(`/topics/${topic}/`);
    await expect(page.locator('.topic-page h1')).toBeVisible();
    await expect(page.locator('.article-card').first()).toBeVisible();
    await noOverflow(page);
  }
  for (const route of ['/', '/series/', '/archive/', '/about/']) {
    await page.goto(route);
    const links = await page.locator('main a[href^="/"]').evaluateAll((nodes) => [...new Set(nodes.map((node) => node.getAttribute('href').split('#')[0]))]);
    for (const link of links) expect((await request.get(link)).ok(), link).toBe(true);
  }
  const feed = await request.get('/feed.xml');
  expect(feed.ok()).toBe(true);
  const feedText = await feed.text();
  expect(feedText).toContain('http://www.w3.org/2005/Atom');
  expect(feedText).toContain(posts[0].url);
  await page.goto('/missing-page');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This page took a different path.');
});

test('code copy works and long code stays inside the reading column', async ({ page, context }, testInfo) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/ai/2026/04/01/foundry-hosted-agents-v2-with-mcp-tools.html');
  const pre = page.locator('.prose pre').first();
  await expect(pre).toBeVisible();
  const expected = await pre.locator('code').textContent();
  await page.getByRole('button', { name: 'Copy code example' }).first().click();
  await expect(page.getByRole('button', { name: 'Copy code example' }).first()).toHaveText('Copied');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied.replace(/\r\n/g, '\n')).toBe(expected);
  await pre.scrollIntoViewIfNeeded();
  await screenshot(page, testInfo, 'code');
  await noOverflow(page);
});

test('small phones and tablet layouts do not overflow', async ({ page }) => {
  for (const width of [320, 768, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of ['/', '/archive/', '/search/', '/topics/agents/']) {
      await page.goto(route);
      await noOverflow(page);
    }
  }
});

test('navigation and reading remain available without JavaScript', async ({ browser }, testInfo) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: testInfo.project.use.viewport,
    baseURL: 'http://127.0.0.1:4173'
  });
  const page = await context.newPage();
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Primary', exact: true });
  await expect(nav.getByRole('link', { name: 'Agents', exact: true })).toBeVisible();
  await nav.getByRole('link', { name: 'Agents', exact: true }).click();
  await expect(page.locator('.topic-page h1')).toHaveText('Agents');
  await page.goto('/search/');
  await page.getByRole('link', { name: 'browse every article in the archive' }).click();
  await expect(page.locator('.archive-row')).toHaveCount((await publishedUrls()).length);
  await noOverflow(page);
  await context.close();
});

test('claims reference assets are local, intact, and browsable', async ({ page, request }) => {
  const assetBase = '/assets/2026/tokenomics/think-fast-tests/';
  await page.goto('/tokenomics/2026/11/03/maximize-ai-insurance-workflow1.html');
  await expect(page.locator('.prose a[href*="github.com/hoopdad/think-fast-tests"]')).toHaveCount(0);
  const references = await page.locator(`.prose a[href^="${assetBase}"]`).evaluateAll(
    (nodes) => [...new Set(nodes.map((node) => node.getAttribute('href')))]
  );
  expect(references).toContain(`${assetBase}bundle-manifest.json`);
  const manifestResponse = await request.get(`${assetBase}bundle-manifest.json`);
  expect(manifestResponse.ok()).toBe(true);
  const manifest = await manifestResponse.json();
  const available = new Set([`${assetBase}bundle-manifest.json`]);
  for (const file of manifest.files) {
    const url = `${assetBase}${file.path}`;
    available.add(url);
    const response = await request.get(url);
    expect(response.ok(), url).toBe(true);
    const hash = createHash('sha256').update(await response.body()).digest('hex');
    expect(hash, url).toBe(file.served_sha256);
  }
  for (const reference of references) expect(available.has(reference), reference).toBe(true);
  for (const file of manifest.files.filter((file) => file.path.endsWith('.html'))) {
    await page.goto(`${assetBase}${file.path}`);
    await expect(page.locator('h1')).toBeVisible();
    const links = await page.locator('a[href]').evaluateAll((nodes) =>
      nodes.map((node) => new URL(node.getAttribute('href'), location.href))
        .filter((url) => url.origin === location.origin)
        .map((url) => url.pathname)
    );
    for (const link of links) expect(available.has(link), link).toBe(true);
  }
  await page.goto(`${assetBase}assets/runs/analysis-h2-r6-wus3-20261029-v2/index.html`);
  await expect(page.locator('svg').first()).toBeVisible();
  await page.locator('a[href="evaluation.html"]').first().click();
  await expect(page).toHaveURL(/\/evaluation\.html$/);
  await expect(page.locator('#repeatability')).toBeVisible();
});

test('posts offer a Markdown copy, AI links, and a citation', async ({ page, context, request }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const post = '/ai/2025/08/06/rag-with-baml.html';
  await page.goto(post);
  await expect(page.locator('link[type="text/markdown"]')).toHaveAttribute('href', /rag-with-baml\.md$/);
  const response = await request.get(post.replace('.html', '.md'));
  expect(response.ok()).toBe(true);
  const markdown = await response.text();
  expect(markdown).toContain('author: "Mike Olivieri"');
  expect(markdown).toContain(`https://hoopdad.github.io${post}`);
  expect(markdown).toContain('{{input.question}}');

  const clipboard = async () => (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n');
  await page.getByText('Use with AI').click();
  await page.getByRole('button', { name: 'Copy as Markdown' }).click();
  await expect(page.locator('.tools-status')).toHaveText('Copied');
  expect(await clipboard()).toBe(markdown);
  const prompt = await page.locator('#tools-prompt').textContent();
  for (const [name, key] of [['Open in GitHub Copilot', 'prompt'], ['Open in ChatGPT', 'q']]) {
    const href = await page.getByRole('link', { name }).getAttribute('href');
    expect(new URL(href).searchParams.get(key)).toBe(prompt);
  }
  await noOverflow(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('.post-tools details[open]')).toHaveCount(0);

  await page.getByText('Cite this post').click();
  await page.getByRole('button', { name: 'Copy citation' }).click();
  await expect.poll(clipboard).toBe(await page.locator('#tools-citation').textContent());
  await noOverflow(page);
});

test('Markdown copies leave out comments and site-only markup', async ({ request }) => {
  const posts = await (await request.get('/search.json')).json();
  for (const post of posts) {
    const response = await request.get(post.url.replace(/\.html$/, '.md'));
    expect(response.ok(), post.url).toBe(true);
    const prose = (await response.text()).replace(/^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?^ {0,3}\1[`~]*[ \t]*$/gm, '');
    expect(prose, post.url).not.toMatch(/<!--|\{:|\{% (post_url|raw)|\]\(\/|localhost/);
  }
});

test('agents can find every Markdown copy from any page', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'For AI agents' })).toHaveAttribute('href', '/llms.txt');
  const index = await (await request.get('/llms.txt')).text();
  expect(index).toMatch(/^# hoopdad dunks\n\n> /);
  expect(index).toContain('please credit Mike Olivieri');
  const listed = [...index.matchAll(/\]\(https:\/\/hoopdad\.github\.io(\/\S+\.md)\): \S/g)].map((match) => match[1]);
  const posts = await (await request.get('/search.json')).json();
  expect(listed.sort()).toEqual(posts.map((post) => post.url.replace(/\.html$/, '.md')).sort());
  await page.goto('/ai/2025/08/06/rag-with-baml.html');
  await expect(page.locator('.reading-meta').getByRole('link', { name: 'Markdown version' })).toHaveAttribute('href', /rag-with-baml\.md$/);
  await noOverflow(page);
});

test('posts open with an In brief box that the Markdown copy repeats', async ({ page, request }) => {
  const post = '/ai/2025/08/06/rag-with-baml.html';
  await page.goto(post);
  const box = page.getByRole('region', { name: 'In brief' });
  await expect(box.getByRole('listitem')).toHaveCount(3);
  await expect(page.locator('.in-brief + #article-content')).toHaveCount(1);
  await expect(page.locator('#article-toc')).not.toContainText('In brief');
  const markdown = await (await request.get(post.replace('.html', '.md'))).text();
  expect(markdown).toContain('## In brief');
  for (const point of await box.getByRole('listitem').allTextContents()) expect(markdown).toContain(`- ${point}`);
  await noOverflow(page);
});

test('Listen reads the post in order, keeps its place, and stays quiet for screen readers', async ({ page }) => {
  await page.addInitScript(() => {
    let voices = [];
    const listeners = [];
    const arrive = (list) => { voices = list; listeners.forEach((listener) => listener()); };
    setTimeout(() => arrive(available.slice(1, 2)), 100); // A robotic voice can arrive first,
    setTimeout(() => arrive(available), 2500); // and the natural ones much later.
    const available = [
      { name: 'Microsoft AvaMultilingual Online (Natural) - English (United States)', lang: 'en-US', voiceURI: 'ava' },
      { name: 'Test Voice', lang: 'en-US', voiceURI: 'test', default: true },
      { name: 'Microsoft Roger Online (Natural) - English (United States)', lang: 'en-US', voiceURI: 'roger' },
      { name: 'Microsoft Ava Online (Natural) - English (United States)', lang: 'en-US', voiceURI: 'ava-us' },
      { name: 'Voix', lang: 'fr-FR', voiceURI: 'voix' },
    ];
    window.spoken = [];
    window.SpeechSynthesisUtterance = function Utterance(text) { this.text = text; };
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        getVoices: () => voices,
        addEventListener: (type, listener) => listeners.push(listener),
        cancel: () => { window.speaking = null; },
        speak: (utterance) => { window.speaking = utterance; window.spoken.push(utterance); utterance.onstart(); },
      },
    });
  });
  const now = () => page.evaluate(() => window.speaking && { text: window.speaking.text, rate: window.speaking.rate, voice: window.speaking.voice?.voiceURI });
  await page.goto('/ai/2025/08/06/rag-with-baml.html');
  const listen = page.locator('#listen-toggle');
  const player = page.getByRole('group', { name: 'Audio controls' });
  await expect(player).toBeHidden();
  expect(await now()).toBeFalsy();
  await expect(listen).toHaveAccessibleDescription(/screen reader/);

  await listen.click();
  await expect(player).toBeVisible();
  await expect(listen).toHaveText('Pause');
  await expect(listen).toBeFocused();
  await expect(page.locator('.tools-status')).toBeEmpty();
  await expect.poll(now).toBeTruthy();
  expect(await now()).toMatchObject({ text: expect.stringMatching(/^Retrieval Augmented Generation/), rate: 1 });
  await expect(player.getByLabel('Voice').locator('option')).toHaveCount(3);
  await noOverflow(page);

  await player.getByRole('button', { name: 'Skip a paragraph' }).click();
  const place = (await now()).text;
  expect(place).toBe('In brief.');
  expect((await now()).voice).toBe('ava-us');
  await player.getByLabel('Speed').selectOption('1.5');
  expect(await now()).toMatchObject({ text: place, rate: 1.5 });
  await player.getByRole('button', { name: 'Pause' }).click();
  expect(await now()).toBeNull();
  await player.getByRole('button', { name: 'Resume' }).click();
  expect((await now()).text).toBe(place);

  await page.evaluate(() => { while (window.speaking) window.speaking.onend(); });
  await expect(player).toBeHidden();
  await expect(listen).toHaveText('Listen');
  const spoken = await page.evaluate(() => window.spoken.map((utterance) => utterance.text));
  const all = spoken.join(' ');
  expect(all).toContain('There is a code example here on the page.');
  expect(all).toContain('ensure table is called internally'); // Short code terms stay in their sentences.
  expect(all).not.toMatch(/Copy code|https?:|Use with AI|Was this helpful/);
  expect(Math.max(...spoken.map((text) => text.length))).toBeLessThanOrEqual(221);

  await listen.click();
  await player.getByRole('button', { name: 'Stop' }).click();
  await expect(listen).toBeFocused();
  expect(await now()).toBeNull();
});

test('tables and code examples are named after their section', async ({ page }) => {
  await page.goto('/tokenomics/2026/07/31/energy-comparison.html');
  await expect(page.getByRole('region', { name: 'Table: Results' })).toHaveCount(1);
  await page.goto('/ai/2025/08/06/rag-with-baml.html');
  await expect(page.getByRole('group', { name: /^Code example: ./ }).first()).toBeVisible();
});
