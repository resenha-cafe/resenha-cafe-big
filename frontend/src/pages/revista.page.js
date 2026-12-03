import { Footer } from '../components/footer.js';
import { SiteHeader } from '../components/revista/site-header.js';
import { SearchForm } from '../components/search/search-form.js';
import { ResultsList } from '../components/search/results-list.js';
import { Loading } from '../components/ui/loading.js';
import { EmptyState } from '../components/ui/empty-state.js';
import { ErrorState } from '../components/ui/error-state.js';
import { EditionView } from '../components/revista/edition-view.js';
import { formatIsoWeek } from '../utils/iso-week.js';
import { searchService } from '../services/search.service.js';
import { editorialService } from '../services/editorial.service.js';
import { LibraryService } from '../services/library/library.service.js';

export class RevistaPage {
  constructor() {
    this.headerRoot = document.getElementById('header-root');
    this.footerRoot = document.getElementById('footer-root');
    this.editionRoot = document.getElementById('edition-root');
    this.searchFormRoot = document.getElementById('search-form-root');
    this.resultsRoot = document.getElementById('results-root');
    this.loadingRoot = document.getElementById('loading-root');
    this.errorRoot = document.getElementById('error-root');
    this.emptyRoot = document.getElementById('empty-root');

    this._assertRoots();

    this.header = new SiteHeader({ root: this.headerRoot });
    this.footer = new Footer({ root: this.footerRoot });
    this.searchForm = new SearchForm({
      root: this.searchFormRoot,
      onSubmit: (query) => this.goToSearch(query),
    });

    this.libraryService = new LibraryService();
    this.resultsList = new ResultsList({
      root: this.resultsRoot,
      items: [],
      libraryService: this.libraryService,
    });

    this.editionComponent = null;
    this.loadingComponent = null;
    this.emptyComponent = null;
    this.errorComponent = null;
    this.searchRequestId = 0;
  }

  _assertRoots() {
    const roots = {
      footerRoot: this.footerRoot,
      editionRoot: this.editionRoot,
      searchFormRoot: this.searchFormRoot,
      resultsRoot: this.resultsRoot,
      loadingRoot: this.loadingRoot,
      errorRoot: this.errorRoot,
      emptyRoot: this.emptyRoot,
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
    this.searchForm.mount();
    this.resultsList.mount();

    // na home a busca só leva à página de resultados: os filtros ficam lá
    this.searchFormRoot
      .querySelectorAll('.search-form__filters, .search-form__limit')
      .forEach((node) => { node.hidden = true; });

    this.loadingRoot.hidden = true;
    this.errorRoot.hidden = true;
    this.emptyRoot.hidden = true;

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
        message: semEdicao ? 'Enquanto isso, você pode buscar evidências abaixo.' : (error.message || 'Tente novamente em instantes.'),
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

  // ---------- Temas: levam à busca com o tema preenchido ----------

  bindTopics() {
    document.querySelectorAll('[data-tema]').forEach((button) => {
      button.addEventListener('click', () => this.searchTopic(button.dataset.tema));
    });
  }

  searchTopic(topic) {
    document.getElementById('busca')?.scrollIntoView({ behavior: 'smooth' });
    const input = this.searchFormRoot.querySelector('input[type="search"], input[type="text"], input:not([type])');
    if (!input) return;
    input.value = topic;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.focus({ preventScroll: true });
  }

  // ---------- Busca ----------

  goToSearch(searchQuery) {
    if (!searchQuery?.isValid) return;
    window.location.assign(`/pages/busca.html?${new URLSearchParams(searchQuery.toQueryParams())}`);
  }

  async handleSearch(searchQuery) {
    const requestId = ++this.searchRequestId;

    this.resultsList.update([]);
    this.searchForm.setLoading(true);
    this.showLoading();
    this.hideError();
    this.hideEmpty();

    try {
      const result = await searchService.search(searchQuery);
      if (requestId !== this.searchRequestId) return;

      this.resultsList.update(result);

      if (!result.hasResults) {
        this.showEmpty('Nenhum resultado encontrado', 'Tente ajustar os filtros.');
      }
    } catch (error) {
      if (requestId !== this.searchRequestId) return;
      this.showError('Erro na busca', error.message || 'Não foi possível carregar os resultados.');
    } finally {
      if (requestId === this.searchRequestId) {
        this.searchForm.setLoading(false);
        this.hideLoading();
      }
    }
  }

  showLoading() {
    this.loadingRoot.hidden = false;
    if (this.loadingComponent) this.loadingComponent.destroy();
    this.loadingComponent = new Loading({ root: this.loadingRoot });
    this.loadingComponent.mount();
  }

  hideLoading() {
    this.loadingRoot.hidden = true;
    if (this.loadingComponent) {
      this.loadingComponent.destroy();
      this.loadingComponent = null;
    }
  }

  showEmpty(title, message) {
    this.emptyRoot.hidden = false;
    if (this.emptyComponent) this.emptyComponent.destroy();
    this.emptyComponent = new EmptyState({ root: this.emptyRoot, title, message, icon: '📄' });
    this.emptyComponent.mount();
  }

  hideEmpty() {
    this.emptyRoot.hidden = true;
    if (this.emptyComponent) {
      this.emptyComponent.destroy();
      this.emptyComponent = null;
    }
  }

  showError(title, message) {
    this.errorRoot.hidden = false;
    if (this.errorComponent) this.errorComponent.destroy();
    this.errorComponent = new ErrorState({ root: this.errorRoot, title, message });
    this.errorComponent.mount();
  }

  hideError() {
    this.errorRoot.hidden = true;
    if (this.errorComponent) {
      this.errorComponent.destroy();
      this.errorComponent = null;
    }
  }
}

export default RevistaPage;
