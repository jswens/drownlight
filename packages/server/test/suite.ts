import type { PackEdits, ThemeOverrides } from '@drownlight/content';
import type {
  GameCreated,
  GameList,
  GameOpened,
  GameSnapshot,
  GameSummary,
  GameWatched,
  HiddenCards,
  PackRules,
  RulesChanged,
  ServerInfo,
  SubmitMove,
} from '@drownlight/protocol';
import { replay, type Move } from '@drownlight/engine';
import { chooseMove } from '@drownlight/bots';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { Channel } from '../src/notify/channels.ts';

export const HOST = 'test-host-key';
export const PUBLIC_URL = 'https://play.test';

/** One way of running the server. Every way must pass the same tests. */
export interface Setup {
  start(channels: Channel[]): Promise<{ port: number; close(): Promise<void> }>;
  live: GameOpened['live'];
  /** What is stored about the theme `drownlight`. */
  overrides(): Promise<ThemeOverrides>;
  /** What is stored about the pack `drownlight`. */
  packEdits(): Promise<PackEdits>;
  /** Stores changes unchecked, as if the files had changed since they were made. */
  breakPackEdits(edits: PackEdits): Promise<void>;
  hasPicture(file: string): Promise<boolean>;
  cleanUp(): void | Promise<void>;
}

export function testServer(setup: Setup): void {
  const sent: string[] = [];
  const chat = { name: 'test', send: async (text: string) => void sent.push(text) };
  let server: Awaited<ReturnType<Setup['start']>>;

  async function call<T>(
    method: string,
    path: string,
    token = '',
    body?: unknown,
  ): Promise<{ status: number; data: T }> {
    const raw = body instanceof Uint8Array;
    const response = await fetch(`http://localhost:${server.port}${path}`, {
      method,
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(body && !raw ? { 'content-type': 'application/json' } : {}),
      },
      ...(body === undefined ? {} : { body: raw ? (body as Uint8Array<ArrayBuffer>) : JSON.stringify(body) }),
    });
    return { status: response.status, data: (await response.json()) as T };
  }

  async function newGame(kinds: ('human' | 'bot')[]) {
    const players = kinds.map((kind, i) => ({ name: `P${i}`, kind }));
    const { status, data } = await call<GameCreated>('POST', '/api/games', HOST, {
      pack: 'drownlight',
      theme: 'drownlight',
      players,
    });
    assert.equal(status, 201);
    return { id: data.id, tokens: data.links.map((l) => l.path?.split('#')[1] ?? '') };
  }
  const move = (id: string, token: string, seq: number, m: Move) =>
    call<GameSnapshot & { error?: { code: string } }>('POST', `/api/games/${id}/moves`, token, {
      seq,
      move: m,
    } satisfies SubmitMove);

  before(async () => {
    server = await setup.start([chat]);
  });
  after(async () => {
    await server.close();
    await setup.cleanUp();
  });

  describe('a game between two people', () => {
    it('plays to the end, survives a restart half way, and can be rebuilt from its move log', async () => {
      const { id, tokens } = await newGame(['human', 'human']);
      const opened = (await call<GameOpened>('GET', `/api/games/${id}`, tokens[0])).data;
      assert.equal(opened.live, setup.live);
      let { view, seq } = opened;
      let restarted = false;
      while (view.phase !== 'over') {
        const seat = view.waitingFor[0]!;
        const mine = (await call<GameSnapshot>('GET', `/api/games/${id}/view`, tokens[seat])).data;
        const result = await move(id, tokens[seat]!, mine.seq, chooseMove(opened.pack, mine.view));
        assert.equal(result.status, 200);
        ({ view, seq } = result.data);
        if (view.round === 4 && !restarted) {
          restarted = true;
          await server.close();
          server = await setup.start([chat]);
        }
      }
      const history = (await call<any>('GET', `/api/games/${id}/history`, HOST)).data;
      assert.equal(history.moves.length, seq);
      assert.deepEqual(JSON.parse(JSON.stringify(replay(history.pack, history.setup, history.moves))), history.state);
      assert.match(sent.at(-1)!, /won Drownlight!/);
    });
  });

  describe('who can do what', () => {
    it('needs the right link or key', async () => {
      const { id, tokens } = await newGame(['human', 'human']);
      assert.equal((await call('GET', `/api/games/${id}`)).status, 401);
      assert.equal((await call('GET', `/api/games/${id}`, 'wrong')).status, 401);
      assert.equal((await call('GET', '/api/games/nope', tokens[0])).status, 404);
      assert.equal((await call('GET', `/api/games/${id}/history`, tokens[0])).status, 401);
      assert.equal((await call('POST', '/api/games', 'wrong', {})).status, 401);
      assert.equal(
        (await call('PUT', '/api/themes/drownlight/items/card.bosun', tokens[0], { name: 'X' })).status,
        401,
      );
      assert.equal((await move(id, tokens[1]!, 0, { type: 'endTurn' })).data.error?.code, 'illegalMove');
    });

    it('never sends hidden cards or keys', async () => {
      const { id, tokens } = await newGame(['human', 'human']);
      const text = JSON.stringify((await call('GET', `/api/games/${id}`, tokens[0])).data);
      for (const secret of ['rng', 'marketDeck', 'prizeDeck', 'checkpoints', 'tokenHash', 'seed'])
        assert.ok(!text.includes(`"${secret}"`), secret);
    });
  });

  describe('moves', () => {
    it('rejects a move made on an old screen, and nonsense', async () => {
      const { id, tokens } = await newGame(['human', 'human']);
      const pass: Move = { type: 'raiseSails', buy: [], trickOrder: 'win' };
      const both = await Promise.all([move(id, tokens[0]!, 0, pass), move(id, tokens[0]!, 0, pass)]);
      assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
      assert.equal((await move(id, tokens[1]!, 1, { type: 'cheat' } as never)).status, 400);
    });

    it('lets bots answer at once, and alerts the next person only once a turn', async () => {
      sent.length = 0;
      const { id, tokens } = await newGame(['human', 'bot', 'human']);
      const after0 = (await move(id, tokens[0]!, 0, { type: 'raiseSails', buy: [], trickOrder: 'win' })).data;
      assert.deepEqual(after0.view.waitingFor, [2]);
      assert.ok(after0.seq > 1);
      await move(id, tokens[2]!, after0.seq, { type: 'adjust', changes: [{ seat: 2, key: 'coin', to: 50 }] });
      assert.equal(sent.length, 2);
      assert.match(sent[1]!, /^P2, it's your turn in Drownlight \(round 1\)\./);
      assert.ok(sent[1]!.endsWith(`https://play.test/g/${id}`));
    });

    for (const watcher of ['a player', 'the host'])
      it(`tells ${watcher} straight away`, { skip: setup.live !== 'stream' }, async () => {
        const { id, tokens } = await newGame(['human', 'human']);
        const stop = new AbortController();
        const response = await fetch(`http://localhost:${server.port}/api/games/${id}/live`, {
          headers: { authorization: `Bearer ${watcher === 'the host' ? HOST : tokens[1]}` },
          signal: stop.signal,
        });
        const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
        let text = (await reader.read()).value ?? '';
        await move(id, tokens[0]!, 0, { type: 'raiseSails', buy: [], trickOrder: 'win' });
        while (!text.includes('data: 1')) text += (await reader.read()).value ?? '';
        stop.abort();
      });
  });

  describe('the host’s window', () => {
    const secrets = [
      'own',
      'hand',
      'deck',
      'tricks',
      'rng',
      'marketDeck',
      'prizeDeck',
      'checkpoints',
      'tokenHash',
      'seed',
    ];
    /** Names of fields that hold something. Numbers are left out: a count shares its name with what it counts. */
    const holding = (value: unknown): string[] =>
      value && typeof value === 'object'
        ? Object.entries(value).flatMap(([key, v]) => [...(typeof v === 'number' ? [] : [key]), ...holding(v)])
        : [];
    const page = async (after: string | null) =>
      (await call<GameList>('GET', `/api/games${after ? `?after=${encodeURIComponent(after)}` : ''}`, HOST)).data;

    it('lists every game, latest move first, without hidden cards', async () => {
      const made = await Promise.all(Array.from({ length: 26 }, () => newGame(['human', 'human'])));
      const moved = made[0]!;
      await move(moved.id, moved.tokens[0]!, 0, { type: 'raiseSails', buy: [], trickOrder: 'win' });
      const seen: GameSummary[] = [];
      for (let after: string | null = null, first = true; first || after; first = false) {
        const { games, next } = await page(after);
        seen.push(...games);
        after = next;
      }
      assert.equal(seen[0]!.id, moved.id);
      assert.deepEqual(seen[0]!.waitingFor, [1]);
      assert.equal(seen[0]!.players[1]!.name, 'P1');
      const ids = seen.map((g) => g.id);
      assert.equal(new Set(ids).size, ids.length);
      for (const { id } of made) assert.ok(ids.includes(id));
      for (const secret of secrets) assert.ok(!holding(seen).includes(secret), secret);
      assert.equal((await call('GET', '/api/games?after=nonsense', HOST)).status, 400);
    });

    it('shows a game without hidden cards, and those only when asked', async () => {
      const { id, tokens } = await newGame(['human', 'human']);
      const { pack: _, ...watched } = (await call<GameWatched>('GET', `/api/games/${id}/watch`, HOST)).data;
      assert.equal(watched.live, setup.live);
      for (const secret of secrets) assert.ok(!holding(watched).includes(secret), secret);
      const { players } = (await call<HiddenCards>('GET', `/api/games/${id}/hidden`, HOST)).data;
      for (const [seat, token] of tokens.entries()) {
        const { view } = (await call<GameSnapshot>('GET', `/api/games/${id}/view`, token)).data;
        assert.deepEqual(players[seat], view.own);
      }
    });

    it('backs up a game so it can be rebuilt, with no working links in it', async () => {
      const { id, tokens } = await newGame(['human', 'bot']);
      await move(id, tokens[0]!, 0, { type: 'raiseSails', buy: [], trickOrder: 'win' });
      const saved = (await call<any>('GET', `/api/games/${id}/backup`, HOST)).data;
      assert.deepEqual(JSON.parse(JSON.stringify(replay(saved.pack, saved.setup, saved.moves))), saved.state);
      assert.equal(saved.seats[0].name, 'P0');
      assert.ok(!JSON.stringify(saved).includes(tokens[0]!));
    });

    it('is closed to players', async () => {
      const { id, tokens } = await newGame(['human', 'human']);
      for (const path of ['', `/${id}/watch`, `/${id}/hidden`, `/${id}/backup`])
        assert.equal((await call('GET', `/api/games${path}`, tokens[0])).status, 401, path);
      assert.equal((await call('GET', '/api/games/nope/watch', HOST)).status, 404);
    });
  });

  describe('rules changed in the app', () => {
    const smuggler = { flags: ['toll'], gain: { coin: 1 }, cost: 3, copies: 2 };
    const change = (body: object, key = HOST) =>
      call<RulesChanged & { error: { problems?: string[] } }>('PATCH', '/api/packs/drownlight', key, {
        theme: 'drownlight',
        ...body,
      });
    const packNow = async () => (await call<ServerInfo>('GET', '/api/info')).data.packs[0]!;
    const undo = async () => {
      await change({
        change: { cards: { smuggler: null }, settings: { winAt: 8 } },
        names: { 'card.smuggler': { name: '', text: '' } },
      });
      assert.deepEqual([await setup.packEdits(), await setup.overrides()], [{}, {}]);
    };

    it('reach new games and leave games in progress alone', async () => {
      const old = await newGame(['human', 'human']);
      const { status, data } = await change({
        change: { cards: { smuggler }, settings: { winAt: 12 } },
        names: { 'card.smuggler': { name: 'Night smuggler', text: 'Hide.' }, 'card.bosun': { name: 'Bosun' } },
      });
      assert.equal(status, 200);
      // A name that matches the original isn't kept.
      assert.deepEqual(data.overrides, { 'card.smuggler': { name: 'Night smuggler', text: 'Hide.' } });
      const fresh = await newGame(['human', 'human']);
      const packOf = async ({ id, tokens }: typeof old) =>
        (await call<GameOpened>('GET', `/api/games/${id}`, tokens[0])).data.pack;
      assert.equal((await packOf(old)).cards.smuggler, undefined);
      assert.equal((await packOf(old)).settings.winAt, 8);
      assert.equal((await packOf(fresh)).cards.smuggler!.copies, 2);
      assert.equal((await packOf(fresh)).settings.winAt, 12);
      assert.deepEqual((await packNow()).themes, ['drownlight']);
      await undo();
    });

    it('are refused as a whole if anything is wrong', async () => {
      const { status, data } = await change({
        change: { cards: { smuggler, bad: { flags: ['moon'] } }, settings: { winAt: 12 } },
        names: { 'card.smuggler': { name: 'Smuggler' } },
      });
      assert.equal(status, 400);
      assert.match(data.error.problems!.join(), /bad\.flags: "moon" is not a faction/);
      assert.equal((await packNow()).pack.settings.winAt, 8);
      assert.equal((await change({ change: { cards: { 'Bad id': smuggler } } })).status, 400);
      assert.equal((await change({ change: { cards: { smuggler } }, theme: 'nope' })).status, 404);
      const many = Object.fromEntries(Array.from({ length: 5000 }, (_, i) => [`card-${i}`, smuggler]));
      assert.equal((await change({ change: { cards: many } })).status, 413);
      assert.equal((await packNow()).pack.cards.smuggler, undefined);
      assert.deepEqual(await setup.overrides(), {});
    });

    it('keep every change when several are made at once, and keep pictures', async () => {
      const art = 'art/card-bosun.svg';
      await call('PUT', '/api/themes/drownlight/items/card.clerk', HOST, { art });
      await Promise.all([
        change({ change: { cards: { smuggler } } }),
        change({ change: { settings: { winAt: 12 } } }),
        change({ names: { 'card.clerk': { name: 'Scribe' } } }),
      ]);
      const { edits } = (await call<PackRules>('GET', '/api/packs/drownlight', HOST)).data;
      assert.deepEqual([Object.keys(edits.cards!), edits.settings], [['smuggler'], { winAt: 12 }]);
      assert.deepEqual(await setup.overrides(), { 'card.clerk': { name: 'Scribe', art } });
      await call('PUT', '/api/themes/drownlight/items/card.clerk', HOST, {});
      await undo();
    });

    it('are set aside if they no longer fit the files, until the host puts them right', async () => {
      const edits = { cards: { smuggler: { flags: ['moon'] } }, settings: { winAt: 12 } };
      await setup.breakPackEdits(edits);
      assert.equal((await packNow()).pack.settings.winAt, 8);
      await newGame(['human', 'human']);
      assert.deepEqual((await call<PackRules>('GET', '/api/packs/drownlight', HOST)).data.edits, edits);
      await undo();
    });

    it('need the host key', async () => {
      const { tokens } = await newGame(['human', 'human']);
      assert.equal((await change({ change: { settings: { winAt: 1 } } }, tokens[0])).status, 401);
      assert.equal((await call('GET', '/api/packs/drownlight', tokens[0])).status, 401);
      assert.equal((await call('GET', '/api/packs/nope', HOST)).status, 404);
    });
  });

  describe('themes', () => {
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

    it('saves names and pictures as files, and cleans up after itself', async () => {
      const { data } = await call<{ file: string }>('POST', '/api/themes/drownlight/pictures', HOST, png);
      const change = { name: 'Quartermaster', art: { file: data.file, x: 10, y: 50, zoom: 2 } };
      assert.equal((await call('PUT', '/api/themes/drownlight/items/card.bosun', HOST, change)).status, 200);
      assert.deepEqual(await setup.overrides(), { 'card.bosun': change });
      assert.equal(
        (await fetch(`http://localhost:${server.port}/content/themes/drownlight/${data.file}`)).headers.get(
          'content-type',
        ),
        'image/png',
      );
      await call('PUT', '/api/themes/drownlight/items/card.bosun', HOST, {});
      assert.deepEqual(await setup.overrides(), {});
      assert.equal(await setup.hasPicture(data.file), false);
    });

    it('keeps every change when several are made at once', async () => {
      const keys = ['card.bosun', 'card.clerk', 'card.deckhand'];
      const put = (key: string, change: object) => call('PUT', `/api/themes/drownlight/items/${key}`, HOST, change);
      await Promise.all(keys.map((key) => put(key, { name: `New ${key}` })));
      assert.deepEqual(Object.keys(await setup.overrides()).sort(), keys);
      const seen = await fetch(`http://localhost:${server.port}/content/themes/drownlight/overrides.json`);
      assert.deepEqual(await seen.json(), await setup.overrides());
      for (const key of keys) await put(key, {});
    });

    it('refuses scripts, odd paths and missing pictures', async () => {
      assert.equal(
        (await call('POST', '/api/themes/drownlight/pictures', HOST, new TextEncoder().encode('<svg onload="x()"/>')))
          .status,
        400,
      );
      for (const art of ['../../../data/games.db', 'uploads/../theme.json', 'uploads/none.png']) {
        assert.equal((await call('PUT', '/api/themes/drownlight/items/card.bosun', HOST, { art })).status, 400, art);
      }
      for (const path of [
        '/content/themes/..%2f..%2fhost-key.txt',
        '/content/themes/..%2fpacks%2fdrownlight%2fgame.json',
        '/..%2fgames.db',
      ]) {
        assert.notEqual((await fetch(`http://localhost:${server.port}${path}`)).status, 200, path);
      }
    });
  });
}
