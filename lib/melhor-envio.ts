const environment =
  process.env.MELHOR_ENVIO_ENVIRONMENT || process.env.VERCEL_ENV;

export const melhorEnvioIsProduction = environment === "production";

export const melhorEnvioApiBaseUrl = melhorEnvioIsProduction
  ? "https://melhorenvio.com.br"
  : "https://sandbox.melhorenvio.com.br";

// Mantém os tokens de teste e de produção em registros separados no mesmo banco.
export const melhorEnvioTokenId = melhorEnvioIsProduction ? 2 : 1;
