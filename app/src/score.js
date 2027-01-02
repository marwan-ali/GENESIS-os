// The one scale of the whole story. Surprise falls as a model learns; the score
// the parent company and the rival speak of rises.
export const mark = (surprise) => +(100 * Math.exp(-surprise)).toFixed(1);
