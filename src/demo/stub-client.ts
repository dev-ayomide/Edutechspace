/** Stands in for ./client in the production build so none of the demo code ships to the live site (see vite.config.ts). */
export function createDemoClient(): never {
  throw new Error('Demo mode is not part of this build.')
}
