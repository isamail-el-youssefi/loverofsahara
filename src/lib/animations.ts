export const fadeUp = {
  initial: { opacity: 0, y: 20 },
  whileInView: { opacity: 1, y: 0 },
  // Trigger once the block's top is 15% into the screen. Not `amount` (a share of the block):
  // a block taller than ~5 screens can never show 20% of itself, so it stayed invisible.
  viewport: { once: true, margin: "0px 0px -15% 0px" },
  transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] as const },
};
