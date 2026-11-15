import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MultiAIReviewComponent } from '../../../src/components/article/multi-ai-review.js';
import * as service from '../../../src/services/multi-ai-review.service.js';

describe('MultiAIReviewComponent', () => {
  let root;
  let component;

  beforeEach(() => {
    root = document.createElement('div');
    component = new MultiAIReviewComponent({ root, doi: '10.1234/abc' });
    vi.clearAllMocks();
  });

  it('deve montar o botão de gerar', () => {
    component.mount();
    const btn = root.querySelector('.multi-ai-review__btn');
    expect(btn).not.toBeNull();
    expect(btn.textContent).toContain('Gerar Resenha Multi-IA');
  });

  it('deve buscar a resenha e renderizar os cards ao clicar', async () => {
    // Mock do Service
    vi.spyOn(service.multiAIReviewService, 'getReview').mockResolvedValue({
      hasReviews: true,
      averageScore: 8.0,
      formattedDate: '14/11/2026',
      reviews: [{ provider: 'OpenAI', model: 'GPT', score: 8, summary: 'Resumo', strengths: [], limitations: [] }]
    });

    component.mount();
    const btn = root.querySelector('.multi-ai-review__btn');
    
    // Clica no botão
    btn.click();
    
    // Espera a promessa resolver
    await new Promise(process.nextTick);

    const cards = root.querySelectorAll('.ai-card');
    expect(cards.length).toBe(1);
    expect(root.textContent).toContain('Média Geral: 8.0');
    expect(btn.textContent).toContain('Gerar Novamente');
  });

  it('deve destruir e limpar o DOM', () => {
    component.mount();
    component.destroy();
    expect(root.innerHTML).toBe('');
  });
});