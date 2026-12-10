import { ApiError, createPayaniApi, memoryTokenStore, unwrap, type AuthTokens } from '../index';

const base = 'http://api.test';

function tokens(accessToken: string, accessMinutes = 15): AuthTokens {
  return {
    accessToken,
    accessTokenExpiresAt: new Date(Date.now() + accessMinutes * 60_000).toISOString(),
    refreshToken: `refresh-${accessToken}`,
    refreshTokenExpiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
  };
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function authResponse(accessToken: string) {
  return {
    ...tokens(accessToken),
    isNewUser: false,
    user: { id: 'u1', phoneNumber: '+94770000010', languageCode: 'ta', roles: ['Customer'] },
  };
}

describe('createPayaniApi', () => {
  it('sends the access token and the app language', async () => {
    const seen: Request[] = [];
    const api = createPayaniApi({
      baseUrl: `${base}/`,
      tokens: memoryTokenStore(tokens('a1')),
      language: () => 'ta',
      fetch: async (request) => {
        seen.push(request);
        return json(200, {
          id: 'u1',
          phoneNumber: '+94770000010',
          languageCode: 'ta',
          roles: [],
          createdAt: '',
        });
      },
    });

    const profile = await unwrap(api.identity.GET('/api/identity/me'));

    expect(profile.phoneNumber).toBe('+94770000010');
    expect(seen[0]!.url).toBe(`${base}/api/identity/me`);
    expect(seen[0]!.headers.get('Authorization')).toBe('Bearer a1');
    expect(seen[0]!.headers.get('Accept-Language')).toBe('ta');
  });

  it('refreshes once after a 401 and retries with the new token', async () => {
    const store = memoryTokenStore(tokens('old'));
    const calls: string[] = [];
    let refreshed = 0;
    const api = createPayaniApi({
      baseUrl: base,
      tokens: store,
      language: () => 'en',
      onRefreshed: () => refreshed++,
      fetch: async (request) => {
        if (request.url.endsWith('/auth/refresh')) {
          calls.push('refresh');
          expect(await request.json()).toEqual({ refreshToken: 'refresh-old' });
          return json(200, authResponse('new'));
        }
        const auth = request.headers.get('Authorization');
        calls.push(auth ?? 'none');
        return auth === 'Bearer new' ? json(200, []) : json(401, { title: 'Unauthorized' });
      },
    });

    const [first, second] = await Promise.all([
      unwrap(api.identity.GET('/api/identity/me/passengers')),
      unwrap(api.identity.GET('/api/identity/me/passengers')),
    ]);

    expect(first).toEqual([]);
    expect(second).toEqual([]);
    expect(calls.filter((call) => call === 'refresh')).toHaveLength(1);
    expect(store.get()!.accessToken).toBe('new');
    expect(refreshed).toBe(1);
  });

  it('refreshes ahead of time when the access token is about to expire', async () => {
    const store = memoryTokenStore(tokens('stale', 0));
    const calls: string[] = [];
    const api = createPayaniApi({
      baseUrl: base,
      tokens: store,
      language: () => 'en',
      fetch: async (request) => {
        calls.push(request.url.endsWith('/auth/refresh') ? 'refresh' : request.headers.get('Authorization')!);
        return request.url.endsWith('/auth/refresh') ? json(200, authResponse('fresh')) : json(200, []);
      },
    });

    await unwrap(api.identity.GET('/api/identity/me/passengers'));

    expect(calls).toEqual(['refresh', 'Bearer fresh']);
  });

  it('signs out when the refresh token is rejected', async () => {
    const store = memoryTokenStore(tokens('old'));
    let signedOut = false;
    const api = createPayaniApi({
      baseUrl: base,
      tokens: store,
      language: () => 'en',
      onSignedOut: () => {
        signedOut = true;
      },
      fetch: async (request) =>
        request.url.endsWith('/auth/refresh')
          ? json(401, { title: 'Expired', code: 'auth.refresh_invalid' })
          : json(401, { title: 'Unauthorized' }),
    });

    await expect(unwrap(api.identity.GET('/api/identity/me'))).rejects.toMatchObject({ status: 401 });
    expect(signedOut).toBe(true);
    expect(store.get()).toBeNull();
  });

  it('turns problem details into an ApiError with the backend code and field errors', async () => {
    const api = createPayaniApi({
      baseUrl: base,
      tokens: memoryTokenStore(),
      language: () => 'en',
      fetch: async () =>
        json(409, {
          title: 'One or more of these seats were just taken. Please pick again.',
          status: 409,
          code: 'hold.seats_taken',
          errors: { seatNumbers: ['Taken'] },
        }),
    });

    const failure = await unwrap(
      api.booking.POST('/api/booking/holds', { body: { tripId: 't1', seatNumbers: ['4'] } }),
    ).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ApiError);
    expect(failure).toMatchObject({
      status: 409,
      code: 'hold.seats_taken',
      fieldErrors: { seatNumbers: ['Taken'] },
    });
  });

  it('reports a network failure as code "network"', async () => {
    const api = createPayaniApi({
      baseUrl: base,
      tokens: memoryTokenStore(),
      language: () => 'en',
      fetch: async () => {
        throw new TypeError('Network request failed');
      },
    });

    await expect(unwrap(api.booking.GET('/api/booking/payment-options'))).rejects.toMatchObject({
      code: 'network',
      isNetwork: true,
    });
  });
});

describe('accessToken', () => {
  it('refreshes an expiring token before handing it out', async () => {
    const store = memoryTokenStore(tokens('old', 0));
    const api = createPayaniApi({
      baseUrl: base,
      tokens: store,
      language: () => 'en',
      fetch: async () => json(200, authResponse('new')),
    });

    expect(await api.accessToken()).toBe('new');
  });

  it('is null when signed out', async () => {
    const api = createPayaniApi({ baseUrl: base, tokens: memoryTokenStore(), language: () => 'en' });

    expect(await api.accessToken()).toBeNull();
  });
});
