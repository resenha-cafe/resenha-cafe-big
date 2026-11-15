import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MultiAIReviewService } from '../../../src/services/multi-ai-review.service.js';

describe('MultiAIReviewService', () => {
  let mockClient;
  let service;

  beforeEach(() => {
    // Criamos um cliente falso para não bater na API de verdade
    mockClient = {
      request: vi.fn()
    };
    service = new MultiAIReviewService(mockClient);
  });

  it('deve obter resenha para DOI válido', async () => {
    // Simula a resposta nova do backend (com o array de reviews)
    mockClient.request.mockResolvedValue({
      success: true,
      review: {
        doi: '10.1234/abc',
        title: 'Artigo Teste',
        reviews: [
          { model: 'gpt-4o', provider: 'OpenAI', score: 8.5 }
        ]
      }
    });

    const result = await service.getReview('10.1234/abc');

    // Verifica se o client foi chamado com a rota e parâmetros corretos
    expect(mockClient.request).toHaveBeenCalledWith('MULTI_AI_REVIEW', expect.objectContaining({
      method: 'GET',
      params: { doi: '10.1234/abc' }
    }));
    
    // Verifica se o Mapper converteu para o Domínio corretamente
    expect(result.hasReviews).toBe(true);
    expect(result.reviews[0].model).toBe('gpt-4o');
    expect(result.reviews[0].score).toBe(8.5);
  });

  it('deve lançar erro para DOI vazio', async () => {
    await expect(service.getReview('')).rejects.toThrow('[MultiAIReviewService] DOI é obrigatório.');
    await expect(service.getReview('   ')).rejects.toThrow('[MultiAIReviewService] DOI é obrigatório.');
  });

  it('deve aceitar level e signal', async () => {
    mockClient.request.mockResolvedValue({ review: { doi: '10.1234/abc', reviews: [] } });
    const controller = new AbortController();
    const signal = controller.signal;
    
    await service.getReview('10.1234/abc', { level: 'detailed', signal });

    // Verifica se o level foi injetado nos parâmetros e o signal foi repassado
    expect(mockClient.request).toHaveBeenCalledWith('MULTI_AI_REVIEW', {
      method: 'GET',
      params: { doi: '10.1234/abc', level: 'detailed' },
      signal: signal
    });
  });
});