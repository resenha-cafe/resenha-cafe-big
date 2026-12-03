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

    this.header = el('header', { className: 'rc-cabecalho' }, [
      el('div', { className: 'rc-topo' }, [menuButton, brand, actions]),
      menu,
    ]);
    this.root.appendChild(this.header);
  }

  destroy() {
    if (this._onKeydown) {
      document.removeEventListener('keydown', this._onKeydown);
      this._onKeydown = null;
    }
    if (this.header) {
      this.header.remove();
      this.header = null;
    }
    this.root.style.display = '';
  }
}

export default SiteHeader;
