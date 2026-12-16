import { describe, it, expect, beforeEach } from 'vitest';
import { SiteHeader } from '../../../src/components/revista/site-header.js';

describe('SiteHeader', () => {
  let root;

  beforeEach(() => {
    document.body.innerHTML = '<div id="header-root"></div>';
    root = document.getElementById('header-root');
  });

  it('mostra a lupa de busca apontando para a página de busca', () => {
    new SiteHeader({ root }).mount();
    const lupa = root.querySelector('.rc-lupa');
    expect(lupa).not.toBeNull();
    expect(lupa.getAttribute('href')).toBe('/pages/busca.html');
    expect(lupa.getAttribute('aria-label')).toBe('Buscar artigos');
  });

  it('cria o botão de voltar ao topo escondido e o remove ao destruir', () => {
    const header = new SiteHeader({ root });
    header.mount();
    const botao = document.querySelector('.rc-voltar-topo');
    expect(botao).not.toBeNull();
    expect(botao.hidden).toBe(true);
    header.destroy();
    expect(document.querySelector('.rc-voltar-topo')).toBeNull();
  });

  it('não duplica o cabeçalho se montar duas vezes', () => {
    const header = new SiteHeader({ root });
    header.mount();
    header.mount();
    expect(root.querySelectorAll('header').length).toBe(1);
    expect(document.querySelectorAll('.rc-voltar-topo').length).toBe(1);
  });
});


describe('SiteHeader: faixa de busca', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="header-root"></div>';
    window.history.replaceState({}, '', '/pages/revista.html');
  });

  it('mostra o campo de busca enviando para a página de busca', () => {
    const root = document.getElementById('header-root');
    new SiteHeader({ root }).mount();
    const form = root.querySelector('form.rc-busca-form');
    expect(form).not.toBeNull();
    expect(form.getAttribute('role')).toBe('search');
    expect(form.getAttribute('action')).toBe('/pages/busca.html');
    expect(root.querySelector('.rc-busca-campo').getAttribute('name')).toBe('q');
  });

  it('não mostra a faixa na própria página de busca', () => {
    window.history.replaceState({}, '', '/pages/busca.html');
    const root = document.getElementById('header-root');
    new SiteHeader({ root }).mount();
    expect(root.querySelector('.rc-faixa-busca')).toBeNull();
    window.history.replaceState({}, '', '/pages/revista.html');
  });

  it('remove a faixa ao destruir', () => {
    const root = document.getElementById('header-root');
    const header = new SiteHeader({ root });
    header.mount();
    header.destroy();
    expect(root.querySelector('.rc-faixa-busca')).toBeNull();
  });
});
