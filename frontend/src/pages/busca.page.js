import { SiteHeader } from '../components/revista/site-header.js';
import { Footer } from '../components/footer.js';
import { SearchForm } from '../components/search/search-form.js';
import { ResultsList } from '../components/search/results-list.js';
import { Loading } from '../components/ui/loading.js';
import { EmptyState } from '../components/ui/empty-state.js';
import { ErrorState } from '../components/ui/error-state.js';
import { SearchQuery } from '../domain/search-query.js';
import { searchService } from '../services/search.service.js';
import { LibraryService } from '../services/library/library.service.js';

const BUSCA_URL = '/pages/busca.html';

/** Lê os parâmetros da busca na URL (os mesmos que SearchQuery.toQueryParams() gera). */
function readParams() {
  const p = new URLSearchParams(window.location.search);
  return {
    query: (p.get('q') || '').trim(),
    yearStart: p.get('yearStart') || '',
    yearEnd: p.get('yearEnd') || '',
    language: p.get('language') || '',
    openAccess: p.get('openAccess') === 'true',
    limit: p.get('limit') || '',
  };
}

/**
 * Página de resultados de busca: pages/busca.html?q=...
 * A home só leva até aqui; os filtros ficam recolhidos em "Filtros".
 */
export class BuscaPage {
  constructor() {
    this.headerRoot = document.getElementById('header-root');
    this.footerRoot = document.getElementById('footer-root');
    this.searchFormRoot = document.getElementById('search-form-root');
    this.resultsRoot = document.getElementById('results-root');
    this.loadingRoot = document.getElementById('loading-root');
    this.errorRoot = document.getElementById('error-root');
    this.emptyRoot = document.getElementById('empty-root');
    this.summaryRoot = document.getElementById('busca-resumo');

    this._assertRoots();

    this.params = readParams();

    this.header = new SiteHeader({ root: this.headerRoot });
    this.footer = new Footer({ root: this.footerRoot });
    this.searchForm = new SearchForm({
      root: this.searchFormRoot,
      initialValues: this.params,
      onSubmit: (searchQuery) => this.goToSearch(searchQuery),
    });

    this.libraryService = new LibraryService();
    this.resultsList = new ResultsList({
      root: this.resultsRoot,
      items: [],
      libraryService: this.libraryService,
    });

    this.loadingComponent = null;
    this.emptyComponent = null;
    this.errorComponent = null;
    this.searchRequestId = 0;
  }

  _assertRoots() {
    const roots = {
      headerRoot: this.headerRoot,
      footerRoot: this.footerRoot,
      searchFormRoot: this.searchFormRoot,
      resultsRoot: this.resultsRoot,
      loadingRoot: this.loadingRoot,
      errorRoot: this.errorRoot,
      emptyRoot: this.emptyRoot,
    };
    for (const [name, root] of Object.entries(roots)) {
      if (!root) throw new Error(`[BuscaPage] Elemento obrigatório ausente: #${name}`);
    }
  }

  mount() {
    this.header.mount();
    this.footer.mount();
    this.searchForm.mount();
    this.resultsList.mount();
    this.collapseFilters();

    this.loadingRoot.hidden = true;
    this.errorRoot.hidden = true;
    this.emptyRoot.hidden = true;

    if (this.params.query) this.runFromUrl();
  }

  /** Move os filtros e o limite para dentro de um <details> "Filtros" (aberto se a URL usa algum). */
  collapseFilters() {
    const filters = this.searchFormRoot.querySelector('.search-form__filters');
    const limit = this.searchFormRoot.querySelector('.search-form__limit');
    const fieldset = this.searchFormRoot.querySelector('.search-form__fieldset');
    if (!filters || !fieldset) return;

    const { yearStart, yearEnd, language, openAccess, limit: limitValue } = this.params;
    const hasFilters = Boolean(yearStart || yearEnd || language || openAccess || limitValue);

    const details = document.createElement('details');
    details.className = 'rc-filtros';
    details.open = hasFilters;

    const summary = document.createElement('summary');
    summary.textContent = 'Filtros';

    details.append(summary, filters);
    if (limit) details.append(limit);
    fieldset.appendChild(details);
  }

  /** Nova busca: vai para a própria página de resultados com os parâmetros na URL. */
  goToSearch(searchQuery) {
    if (!searchQuery?.isValid) {
      const message = searchQuery?.validationErrors?.()[0]?.message || 'Revise os campos da busca.';
      this.showError('Busca inválida', message);
      return;
    }
    window.location.assign(`${BUSCA_URL}?${new URLSearchParams(searchQuery.toQueryParams())}`);
  }

  runFromUrl() {
    const { query } = this.params;
    document.title = `${query} — Busca | Resenha & Café`;
    if (this.summaryRoot) this.summaryRoot.textContent = `Resultados para “${query}”.`;

    const searchQuery = new SearchQuery(this.params);
    if (!searchQuery.isValid) {
      this.showError('Busca inválida', searchQuery.validationErrors()[0]?.message || 'Revise os campos da busca.');
      return;
    }
    this.handleSearch(searchQuery);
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
        this.showEmpty('Nenhum resultado encontrado', 'Tente ajustar os filtros ou usar outras palavras.');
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

export default BuscaPage;
