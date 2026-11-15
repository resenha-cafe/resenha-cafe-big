import { describe, it, expect } from 'vitest';
import { mapMultiAIReview } from '../../../../src/services/mappers/multi-ai-review.mapper.js';

describe('mapMultiAIReview', () => {
  it('deve mapear a resposta do backend corretamente', () => {
    const raw = {
      review: {
        doi: '10.1234/abc',
        title: 'Artigo Teste',
        generatedAt: '2026-11-14T00:00:00Z',
        reviews: [
          { model: 'gpt-4o', provider: 'OpenAI', score: 8.5, strengths: ['A'], limitations: ['B'] }
        ]
      }
    };

    const result = mapMultiAIReview(raw);
    expect(result.doi).toBe('10.1234/abc');
    expect(result.reviews.length).toBe(1);
    expect(result.reviews[0].score).toBe(8.5);
  });

  it('deve retornar MultiAIReview.empty para raw inválido', () => {
    const result = mapMultiAIReview(null);
    expect(result.hasReviews).toBe(false);
  });
});