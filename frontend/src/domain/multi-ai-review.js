import { deepFreeze } from '../utils/deep-freeze.js';

export class MultiAIReview {
  constructor({ doi = '', title = '', reviews = [], generatedAt = '' } = {}) {
    this.doi = typeof doi === 'string' ? doi : '';
    this.title = typeof title === 'string' ? title : '';
    this.generatedAt = typeof generatedAt === 'string' ? generatedAt : '';
    
    this.reviews = Array.isArray(reviews) ? reviews.map(r => ({
      model: r.model || '',
      provider: r.provider || '',
      summary: r.summary || '',
      strengths: Array.isArray(r.strengths) ? [...r.strengths] : [],
      limitations: Array.isArray(r.limitations) ? [...r.limitations] : [],
      score: Number(r.score) || 0,
    })) : [];
    
    deepFreeze(this);
  }

  get hasReviews() { return this.reviews.length > 0; }
  get hasDoi() { return this.doi.trim().length > 0; }
  
  get averageScore() {
    if (!this.hasReviews) return 0;
    const sum = this.reviews.reduce((acc, r) => acc + r.score, 0);
    return sum / this.reviews.length;
  }

  get formattedDate() {
    if (!this.generatedAt) return '';
    try {
      return new Date(this.generatedAt).toLocaleDateString('pt-BR', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
      });
    } catch {
      return this.generatedAt;
    }
  }
  
  static empty(doi = '') { return new MultiAIReview({ doi }); }
}
export default MultiAIReview;