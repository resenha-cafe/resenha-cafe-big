import { test, expect } from '@playwright/test';

test('carregar artigo válido pelo DOI', async ({ page }) => {
  const doi = '10.1590/s0104-07072008000400018';
  
  // Loga erros do navegador no terminal
  page.on('pageerror', err => console.log('ERRO NO NAVEGADOR:', err.message));
  page.on('console', msg => {
    if (msg.type() === 'error') console.log('ERRO NO CONSOLE:', msg.text());
  });

  await page.goto(`http://localhost:3000/pages/artigo.html?doi=${encodeURIComponent(doi)}`);

  const title = page.locator('.article-header__title');
  
  try {
    await expect(title).not.toBeEmpty({ timeout: 15000 });
  } catch (error) {
    console.log("\n\n========== O QUE TEM NA TELA ==========\n");
    console.log(await page.locator('main.article-page').innerHTML());
    console.log("\n=======================================\n\n");
    throw error;
  }
});