import { MultiAIReview } from '../../domain/multi-ai-review.js';

export function mapMultiAIReview(raw) {
  // O backend retorna { success: true, review: { doi, title, reviews: [...] } }
  const reviewData = raw?.review ?? raw;
  
  if (!reviewData || typeof reviewData !== 'object') {
    return MultiAIReview.empty('');
  }

  return new MultiAIReview({
    doi: reviewData.doi || '',
    title: reviewData.title || '',
    generatedAt: reviewData.generatedAt || '',
    reviews: Array.isArray(reviewData.reviews) ? reviewData.reviews : [],
  });
}

export default mapMultiAIReview;