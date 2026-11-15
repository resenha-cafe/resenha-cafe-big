import { describe, it, expect } from 'vitest';
import { MultiAIReview } from '../../../src/domain/multi-ai-review.js';

describe('MultiAIReview', () => {
  it('deve criar uma instância válida e calcular a média', () => {
    const review = new MultiAIReview({
      doi: '10.1234/abc',
      title: 'Teste',
      reviews: [
        { model: 'gpt-4', provider: 'OpenAI', score: 8 },
        { model: 'claude', provider: 'Anthropic', score: 9 }
      ]
    });

    expect(review.hasDoi).toBe(true);
    expect(review.hasReviews).toBe(true);
    expect(review.reviews.length).toBe(2);
    expect(review.averageScore).toBe(8.5);
  });

  it('deve retornar hasReviews falso se não houver reviews', () => {
    const review = new MultiAIReview({ doi: '10.1234/abc' });
    expect(review.hasReviews).toBe(false);
    expect(review.averageScore).toBe(0);
  });

  it('deve criar instância vazia com empty()', () => {
    const review = MultiAIReview.empty('10.1234/xyz');
    expect(review.doi).toBe('10.1234/xyz');
    expect(review.hasReviews).toBe(false);
  });

  it('deve ser imutável (deepFreeze)', () => {
    const review = new MultiAIReview({ doi: '10.1234/abc' });
    expect(Object.isFrozen(review)).toBe(true);
  });
});