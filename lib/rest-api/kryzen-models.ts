/** Model IDs advertised by Kryzen and verified with non-streaming chat completions. No credentials. */
export const KRYZEN_MODELS = [
  { slug: "deepseek-ml", name: "DeepSeek V4.1 Flash Fast · ML", model: "ml/deepseek-v4.1-flash-1017-fast" },
  { slug: "deepseek-nu", name: "DeepSeek V4.1 Flash · NU", model: "nu/deepseek/deepseek-v4.1-flash:free" },
  { slug: "ergo-nu", name: "Ergo 1.0 · NU", model: "nu/amazon/ergo-1.0:free" },
  { slug: "deepseek-exp", name: "DeepSeek V4.1 Flash · EXP", model: "exp/deepseek-v4.1-flash:free" },
] as const;
