import { multiAIReviewService } from '../../services/multi-ai-review.service.js';

export class MultiAIReviewComponent {
  constructor({ root, doi }) {
    if (!root || typeof root.appendChild !== 'function') {
      throw new Error('[MultiAIReviewComponent] root deve ser um nó DOM válido.');
    }
    if (!doi) {
      throw new Error('[MultiAIReviewComponent] DOI é obrigatório.');
    }
    this.root = root;
    this.doi = doi;
    this.container = null;
    this.resultsRoot = null;
    this.isMounted = false;
    this.isLoading = false;
  }

  mount() {
    if (this.isMounted) return;
    this.root.replaceChildren(); // Mais seguro que innerHTML = ''
    this.root.hidden = false;

    this.container = document.createElement('section');
    this.container.className = 'multi-ai-review';

    const title = document.createElement('h2');
    title.textContent = 'Resenha Multi-IA';
    this.container.appendChild(title);

    const desc = document.createElement('p');
    desc.textContent = 'Gere uma análise crítica deste artigo usando múltiplos modelos de Inteligência Artificial.';
    this.container.appendChild(desc);

    const button = document.createElement('button');
    button.className = 'multi-ai-review__btn';
    button.textContent = '✨ Gerar Resenha Multi-IA';
    button.onclick = () => this._fetchReview(button);
    this.container.appendChild(button);

    this.resultsRoot = document.createElement('div');
    this.resultsRoot.className = 'multi-ai-review__results';
    this.resultsRoot.setAttribute('aria-live', 'polite'); // Acessibilidade
    this.container.appendChild(this.resultsRoot);

    this.root.appendChild(this.container);
    this.isMounted = true;
  }

  async _fetchReview(button) {
    if (this.isLoading) return;
    this.isLoading = true;
    button.disabled = true;
    button.textContent = 'Analisando com IAs...';
    
    this.resultsRoot.replaceChildren();
    const loadingMsg = document.createElement('div');
    loadingMsg.className = 'loading';
    loadingMsg.textContent = 'Consultando modelos (isso pode levar alguns segundos)...';
    this.resultsRoot.appendChild(loadingMsg);

    try {
      const review = await multiAIReviewService.getReview(this.doi);
      this._renderResults(review);
      
      // Sucesso: atualiza o botão para não ficar travado no loading
      button.textContent = '✨ Gerar Novamente';
      button.disabled = false;
    } catch (error) {
      this.resultsRoot.replaceChildren();
      const errMsg = document.createElement('div');
      errMsg.className = 'error-state';
      errMsg.textContent = `Erro ao gerar resenha: ${error.message}`;
      this.resultsRoot.appendChild(errMsg);
      
      button.disabled = false;
      button.textContent = '✨ Tentar Novamente';
    } finally {
      this.isLoading = false;
    }
  }

  _renderResults(review) {
    this.resultsRoot.replaceChildren();
    
    if (!review || !review.hasReviews) {
      const empty = document.createElement('p');
      empty.textContent = 'Nenhuma resenha encontrada.';
      this.resultsRoot.appendChild(empty);
      return;
    }

    // Cabeçalho de Resultados (Média e Data)
    const metaHeader = document.createElement('div');
    metaHeader.className = 'multi-ai-review__meta';
    
    const avg = document.createElement('strong');
    avg.textContent = `Média Geral: ${review.averageScore.toFixed(1)} / 10`;
    metaHeader.appendChild(avg);
    
    if (review.formattedDate) {
      const dateSpan = document.createElement('span');
      dateSpan.textContent = `Gerado em: ${review.formattedDate}`;
      metaHeader.appendChild(dateSpan);
    }
    this.resultsRoot.appendChild(metaHeader);

    // Cards das IAs
    review.reviews.forEach(r => {
      const card = document.createElement('div');
      card.className = 'ai-card fade-in';
      
      const header = document.createElement('div');
      header.className = 'ai-card__header';
      
      const title = document.createElement('h3');
      title.textContent = `${r.provider} - ${r.model}`;
      
      const score = document.createElement('span');
      score.className = 'ai-card__score';
      score.textContent = `Nota: ${r.score.toFixed(1)}`;
      
      header.appendChild(title);
      header.appendChild(score);
      card.appendChild(header);
      
      const summary = document.createElement('p');
      summary.className = 'ai-card__summary';
      summary.textContent = r.summary;
      card.appendChild(summary);
      
      const lists = document.createElement('div');
      lists.className = 'ai-card__lists';
      
      const createList = (label, items, className) => {
        if (!items || items.length === 0) return null;
        const div = document.createElement('div');
        div.className = className;
        const strong = document.createElement('strong');
        strong.textContent = label;
        div.appendChild(strong);
        const ul = document.createElement('ul');
        items.forEach(i => {
          const li = document.createElement('li');
          li.textContent = i;
          ul.appendChild(li);
        });
        div.appendChild(ul);
        return div;
      };

      const strengthsDiv = createList('Pontos Fortes:', r.strengths, 'ai-list--strengths');
      const limitsDiv = createList('Limitações:', r.limitations, 'ai-list--limitations');
      
      if (strengthsDiv) lists.appendChild(strengthsDiv);
      if (limitsDiv) lists.appendChild(limitsDiv);
      
      card.appendChild(lists);
      this.resultsRoot.appendChild(card);
    });
  }

  destroy() {
    if (!this.isMounted) return;
    if (this.container) {
      this.container.remove();
      this.container = null;
    }
    this.root.replaceChildren();
    this.root.hidden = false;
    this.isMounted = false;
  }
}
export default MultiAIReviewComponent;