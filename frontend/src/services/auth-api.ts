import { ApiUrl } from '@/constants/api';

export type Role = 'ADMIN' | 'USER';
export type User = {
  id: number;
  nome: string;
  email: string;
  telefone: string | null;
  fotoPerfil: string | null;
  role: Role;
};
export type Session = { token: string; user: User };
export type RegisterInput = { nome: string; email: string; telefone?: string; senha: string };

/** Falha passageira de comunicação: sem conexão, tempo esgotado ou servidor fora do ar. */
export type FailureReason = 'offline' | 'timeout' | 'unavailable';

export class ApiError extends Error {
  constructor(
    message: string,
    /** Código HTTP; ausente quando a requisição nem chegou ao servidor. */
    public status?: number,
    /** Campos extras da resposta de erro (ex.: pendências de publicação). */
    public data: Record<string, unknown> = {},
    /** Preenchido quando a falha é de comunicação, não uma resposta da API. */
    public reason?: FailureReason
  ) {
    super(message);
  }
}

const FAILURE_MESSAGES: Record<FailureReason, string> = {
  offline: 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.',
  timeout: 'O servidor demorou para responder. Tente novamente em instantes.',
  unavailable: 'O servidor está temporariamente indisponível. Tente novamente em instantes.',
};

// O servidor (Render) desliga quando fica sem uso e leva até cerca de um minuto para voltar.
const READ_TIMEOUT = 20000;
const WRITE_TIMEOUT = 60000;
/** Esperas entre as novas tentativas de uma consulta (GET) que falhou por comunicação. */
const RETRY_DELAYS = [1500, 4000];
/** Respostas do proxy enquanto o serviço reinicia ou é publicado. */
const GATEWAY_STATUS = [502, 503, 504];

type Options = {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  token?: string;
  timeout?: number;
  keepalive?: boolean;
  /** Novas tentativas após falha de comunicação. Padrão: 2 em GET; 0 nas demais (não são repetidas às cegas). */
  retries?: number;
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function attempt<T>(path: string, { method = 'GET', body, token, timeout, keepalive }: Options): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeout ?? (method === 'GET' ? READ_TIMEOUT : WRITE_TIMEOUT));

  let response: Response;
  let data: { message?: string } | null;
  try {
    response = await fetch(`${ApiUrl}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(token !== undefined && { Authorization: `Bearer ${token}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
      ...(keepalive && { keepalive: true }),
    });
    data = await response.json().catch(() => null);
  } catch {
    const reason: FailureReason = timedOut ? 'timeout' : 'offline';
    throw new ApiError(FAILURE_MESSAGES[reason], undefined, {}, reason);
  } finally {
    clearTimeout(timer);
  }
  if (timedOut) throw new ApiError(FAILURE_MESSAGES.timeout, undefined, {}, 'timeout');

  if (!response.ok) {
    // Página de erro do proxy (sem a mensagem da API): o serviço está reiniciando ou fora do ar.
    if (GATEWAY_STATUS.includes(response.status) && typeof data?.message !== 'string') {
      throw new ApiError(FAILURE_MESSAGES.unavailable, response.status, {}, 'unavailable');
    }
    throw new ApiError(
      data?.message ?? 'Não foi possível concluir a solicitação.',
      response.status,
      data ?? {}
    );
  }
  return data as T;
}

export async function request<T>(path: string, options: Options): Promise<T> {
  const retries = options.retries ?? ((options.method ?? 'GET') === 'GET' ? RETRY_DELAYS.length : 0);
  for (let tries = 0; ; tries += 1) {
    try {
      return await attempt<T>(path, options);
    } catch (error) {
      if (!(error instanceof ApiError) || error.reason === undefined || tries >= retries) throw error;
      await wait(RETRY_DELAYS[Math.min(tries, RETRY_DELAYS.length - 1)]);
    }
  }
}

/**
 * Acorda o servidor logo que o aplicativo abre, para que as primeiras telas não esperem o
 * reinício do serviço. Não mostra erros: as telas tratam a própria falha de conexão.
 */
export function warmUpApi() {
  attempt('/api/saude', { timeout: WRITE_TIMEOUT }).catch(() => undefined);
}

export async function login(email: string, senha: string): Promise<Session> {
  const { token, usuario } = await request<{ token: string; usuario: User }>('/api/usuarios/login', {
    method: 'POST',
    body: { email, senha },
  });
  return { token, user: usuario };
}

export function register(input: RegisterInput) {
  return request<User>('/api/usuarios', { method: 'POST', body: input });
}

/** Usuário e perfil atuais segundo o backend. */
export async function fetchCurrentUser(token: string, timeout?: number, retries?: number) {
  return (await request<{ usuario: User }>('/api/usuarios/me', { token, timeout, retries })).usuario;
}


/** Remove a foto de perfil do usuário da sessão e devolve o usuário atualizado. */
export async function deleteProfilePhoto(token: string) {
  return (await request<{ usuario: User }>('/api/usuarios/me/foto', { method: 'DELETE', token })).usuario;
}
