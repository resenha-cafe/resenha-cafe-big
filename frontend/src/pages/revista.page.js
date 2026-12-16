import { Footer } from '../components/footer.js';
import { SiteHeader } from '../components/revista/site-header.js';
import { Loading } from '../components/ui/loading.js';
import { ErrorState } from '../components/ui/error-state.js';
import { EditionView } from '../components/revista/edition-view.js';
import { formatIsoWeek } from '../utils/iso-week.js';
import { editorialService } from '../services/editorial.service.js';

export class RevistaPage {
  constructor() {
    this.headerRoot = document.getElementById('header-root');
    this.footerRoot = document.getElementById('footer-root');
    this.editionRoot = document.getElementById('edition-root');

    this._assertRoots();

    this.header = new SiteHeader({ root: this.headerRoot });
    this.footer = new Footer({ root: this.footerRoot });

    this.editionComponent = null;
  }

  _assertRoots() {
    const roots = {
      footerRoot: this.footerRoot,
      editionRoot: this.editionRoot,
    };
    for (const [name, root] of Object.entries(roots)) {
      if (!root) {
        throw new Error(`[RevistaPage] Elemento obrigatório ausente: #${name}`);
      }
    }
  }

  mount() {
    this.header.mount();
    this.footer.mount();
    this.bindTopics();
    this.loadEdition();
  }

  // ---------- Edição da semana ----------

  async loadEdition() {
    const loading = new Loading({ root: this.editionRoot });
    loading.mount();
    try {
      const latest = await editorialService.latestEdition();
      // a resenha de capa alimenta a seção "01 / A resenha principal"; se falhar, a página segue sem o trecho
      const coverQuestion = latest.cover
        ? await editorialService.question(latest.cover.slug).then((r) => r.question).catch(() => null)
        : null;

      loading.destroy();
      this.editionComponent = new EditionView({
        root: this.editionRoot,
        reviewRoot: document.getElementById('review-root'),
        data: { ...latest, coverQuestion },
      });
      this.editionComponent.mount();

      // links como /revista.html#outras: rola depois que as seções existem
      if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    } catch (error) {
      loading.destroy();
      const semEdicao = error.code === 'EDITION_NOT_FOUND';
      const state = new ErrorState({
        root: this.editionRoot,
        title: semEdicao ? 'A primeira edição está a caminho' : 'Não foi possível carregar a edição',
        message: semEdicao ? 'Enquanto isso, você pode buscar evidências no campo de busca no topo da página.' : (error.message || 'Tente novamente em instantes.'),
      });
      state.mount();
    }
  }

  // ---------- Cabeçalho: faixa da edição e menu ----------

  setEditionBand(edition) {
    const band = document.getElementById('rc-faixa-edicao');
    if (!band || !edition) return;
    const week = formatIsoWeek(edition.week);
    band.textContent = `Edição nº ${edition.number}${week ? ` · ${week}` : ''}`;
  }

  // ---------- Temas: levam à página de busca com o tema preenchido ----------

  bindTopics() {
    document.querySelectorAll('[data-tema]').forEach((button) => {
      button.addEventListener('click', () => this.searchTopic(button.dataset.tema));
    });
  }

  searchTopic(topic) {
    if (!topic) return;
    window.location.assign(`/pages/busca.html?${new URLSearchParams({ q: topic })}`);
  }
}

export default RevistaPage;
