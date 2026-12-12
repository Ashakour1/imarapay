export const brand = {
  name: "ImaraPay",
  domain: "getimarapay.com",
  legalName: "Imara Financial Technologies", // the company; ImaraPay is its flagship product
  tagline: "One Platform. Every Payment.",
} as const;

export function mail(box: string) {
  return `${box}@${brand.domain}`;
}
