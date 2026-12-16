// src/components/revista/site-header.js

/**
 * Cabeçalho compacto da revista (menu ☰ | marca | Podcast · Quem somos · TCC Guiado).
 * Usado por todas as páginas, para o visual ficar igual em qualquer uma.
 *
 * Todos os links são absolutos (começam com "/"), então funcionam em
 * qualquer página. Nada que vem da API entra aqui: o DOM é montado com
 * createElement/textContent.
 */

const HOME = '/pages/revista.html';

const MENU_LINKS = [
  ['A pergunta da semana', `${HOME}#pergunta`],
  ['Perguntas', `${HOME}#outras`],
  ['Como funciona', `${HOME}#como-funciona`],
  ['Resenha', `${HOME}#resenha`],
  ['Ferramentas', `${HOME}#ferramentas`],
  ['Buscar', '/pages/busca.html'],
  ['Podcast', '/pages/podcast.html'],
  ['Quem somos', '/pages/quem-somos.html'],
];

const SECONDARY_LINKS = [
  ['Podcast', '/pages/podcast.html'],
  ['Quem somos', '/pages/quem-somos.html'],
];

function el(tag, { className, text, attrs = {} } = {}, children = []) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  for (const child of children) node.appendChild(child);
  return node;
}

export class SiteHeader {
  /**
   * @param {Object} options
   * @param {Node} options.root - Nó onde o cabeçalho será montado (ex.: #header-root).
   */
  constructor({ root } = {}) {
    if (!root || typeof root.appendChild !== 'function') {
      throw new Error('[SiteHeader] root deve ser um nó DOM válido (#header-root ausente?).');
    }
    this.root = root;
    this.header = null;
    this._onKeydown = null;
    this._topButton = null;
    this._onScroll = null;
    this.faixa = null;
  }

  mount() {
    if (this.header) return;

    // O cabeçalho fica fixo no topo: o contêiner não pode virar a "caixa" que o limita.
    this.root.style.display = 'contents';

    const menuButton = el(
      'button',
      {
        className: 'rc-menu-botao',
        attrs: {
          type: 'button',
          'aria-expanded': 'false',
          'aria-controls': 'rc-menu',
          'aria-label': 'Abrir menu',
        },
      },
      [el('span'), el('span'), el('span')]
    );

    // Lupa discreta: a busca existe, mas não é a protagonista.
    const lupa = el('a', {
      className: 'rc-lupa',
      attrs: { href: '/pages/busca.html', 'aria-label': 'Buscar artigos' },
    });
    const svgNs = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNs, 'svg');
    for (const [name, value] of Object.entries({
      viewBox: '0 0 24 24', width: '20', height: '20', fill: 'none', stroke: 'currentColor',
      'stroke-width': '2', 'stroke-linecap': 'round', 'aria-hidden': 'true', focusable: 'false',
    })) svg.setAttribute(name, value);
    const circulo = document.createElementNS(svgNs, 'circle');
    circulo.setAttribute('cx', '10.5');
    circulo.setAttribute('cy', '10.5');
    circulo.setAttribute('r', '6.5');
    const cabo = document.createElementNS(svgNs, 'line');
    cabo.setAttribute('x1', '15.5');
    cabo.setAttribute('y1', '15.5');
    cabo.setAttribute('x2', '21');
    cabo.setAttribute('y2', '21');
    svg.appendChild(circulo);
    svg.appendChild(cabo);
    lupa.appendChild(svg);

    const brand = el(
      'a',
      {
        className: 'rc-marca',
        attrs: { href: HOME, 'aria-label': 'Resenha & Café, página inicial' },
      },
      [
        el('span', { text: 'Resenha', attrs: { 'aria-hidden': 'true' } }),
        el('img', {
          className: 'rc-marca-logo',
          attrs: { src: '/assets/resenha-cafe-logo.svg', alt: '', width: '44', height: '44' },
        }),
        el('span', { text: 'Café', attrs: { 'aria-hidden': 'true' } }),
      ]
    );

    const actions = el('div', { className: 'rc-acoes' }, [
      ...SECONDARY_LINKS.map(([label, href]) =>
        el('a', { className: 'rc-acao-secundaria', text: label, attrs: { href } })
      ),
      el('a', { className: 'rc-acao-destaque', text: 'TCC Guiado', attrs: { href: `${HOME}#ferramentas` } }),
    ]);

    const menu = el(
      'nav',
      {
        className: 'rc-menu-painel',
        attrs: { id: 'rc-menu', 'aria-label': 'Seções da revista' },
      },
      MENU_LINKS.map(([label, href]) => el('a', { text: label, attrs: { href } }))
    );
    menu.hidden = true;

    const setOpen = (open) => {
      menu.hidden = !open;
      menuButton.setAttribute('aria-expanded', String(open));
      menuButton.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    };

    menuButton.addEventListener('click', () => setOpen(menu.hidden));
    menu.addEventListener('click', (event) => {
      if (event.target.closest('a')) setOpen(false);
    });

    this._onKeydown = (event) => {
      if (event.key === 'Escape' && !menu.hidden) {
        setOpen(false);
        menuButton.focus();
      }
    };
    document.addEventListener('keydown', this._onKeydown);

    // Botão de voltar ao topo: aparece depois de rolar a página.
    this._topButton = el('button', {
      className: 'rc-voltar-topo',
      text: '↑',
      attrs: { type: 'button', 'aria-label': 'Voltar ao topo', hidden: '' },
    });
    this._onScroll = () => {
      this._topButton.hidden = window.scrollY < 600;
    };
    this._topButton.addEventListener('click', () => {
      const calmo = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: calmo ? 'auto' : 'smooth' });
    });
    window.addEventListener('scroll', this._onScroll, { passive: true });
    document.body.appendChild(this._topButton);

    // Faixa de busca no topo (referência: The Strategist): discreta, não compete com a revista.
    const emBusca = /\/busca\.html$/.test(window.location.pathname);
    if (!emBusca) {
      const campo = el('input', {
        className: 'rc-busca-campo',
        attrs: {
          type: 'search',
          name: 'q',
          placeholder: 'Procure por “home office”…',
          'aria-label': 'Buscar artigos científicos',
          autocomplete: 'off',
          enterkeyhint: 'search',
        },
      });
      const botao = el('button', {
        className: 'rc-busca-botao',
        attrs: { type: 'submit', 'aria-label': 'Buscar' },
      });
      const icone = svg.cloneNode(true);
      icone.setAttribute('width', '18');
      icone.setAttribute('height', '18');
      botao.appendChild(icone);
      const form = el(
        'form',
        { className: 'rc-busca-form', attrs: { role: 'search', action: '/pages/busca.html', method: 'get' } },
        [campo, botao]
      );
      this.faixa = el('div', { className: 'rc-faixa-busca' }, [
        el('p', { className: 'rc-faixa-busca-lema', text: 'Curiosidade primeiro, evidências depois.' }),
        form,
      ]);
      // A lupa do cabeçalho leva ao campo (sobe ao topo e foca).
      lupa.addEventListener('click', (event) => {
        event.preventDefault();
        const calmo = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: 0, behavior: calmo ? 'auto' : 'smooth' });
        campo.focus({ preventScroll: true });
      });
    }

    this.header = el('header', { className: 'rc-cabecalho' }, [
      el('div', { className: 'rc-topo' }, [el('div', { className: 'rc-esquerda' }, [menuButton, lupa]), brand, actions]),
      menu,
    ]);
    this.root.appendChild(this.header);
    if (this.faixa) this.root.appendChild(this.faixa);
  }

  destroy() {
    if (this._onKeydown) {
      document.removeEventListener('keydown', this._onKeydown);
      this._onKeydown = null;
    }
    if (this._onScroll) {
      window.removeEventListener('scroll', this._onScroll);
      this._onScroll = null;
    }
    if (this._topButton) {
      this._topButton.remove();
      this._topButton = null;
    }
    if (this.faixa) {
      this.faixa.remove();
      this.faixa = null;
    }
    if (this.header) {
      this.header.remove();
      this.header = null;
    }
    this.root.style.display = '';
  }
}

export default SiteHeader;
