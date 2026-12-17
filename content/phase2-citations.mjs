// Claim-level editorial review. A null citation denotes the editors' own
// explanation or application, not a claim attributed to a verse or hadith.
import review from './phase2-citations.json' with { type: 'json' };

export const phase2Sources = review.sources;
export const phase2Articles = review.articles;
export const exactVerse = /^\d+\/\d+(?:-\d+)?$/;

export function applyPhase2Citations(article) {
  const record = phase2Articles[article.slug];
  if (!record) return article;
  const { refs, edits = {}, headings = {}, expectedHeadings } = record;
  if (article.qualityTier !== 'pillar' || refs.length !== article.sections.length ||
      expectedHeadings.length !== refs.length ||
      article.sections.some(([heading], index) => heading !== expectedHeadings[index])) {
    throw new Error('Citation review no longer fits the published article: ' + article.slug);
  }
  if ([...Object.keys(edits), ...Object.keys(headings)].some((key) => !/^[1-9]\d*$/.test(key) || Number(key) > refs.length)) {
    throw new Error('Citation review contains an invalid edit position: ' + article.slug);
  }
  const sourceKeys = new Set(article.sourceKeys);
  const sections = article.sections.map(([heading, paragraph], index) => {
    const ref = refs[index];
    if (ref !== null && (typeof ref !== 'string' || (!exactVerse.test(ref) &&
        !(Object.hasOwn(phase2Sources, ref) || sourceKeys.has(ref))))) {
      throw new Error('Unknown citation on ' + article.slug + ' section ' + (index + 1));
    }
    if (ref && !exactVerse.test(ref)) sourceKeys.add(ref);
    const edited = edits[index + 1] ?? paragraph;
    return [headings[index + 1] ?? heading, edited, ref, ref === null ? 'editorial' : null];
  });
  return { ...article, sections, sourceKeys: [...sourceKeys], claimCitationsReviewed: true };
}
