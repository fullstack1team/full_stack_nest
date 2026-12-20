import { OpenaiService } from './openai.service';

describe('OpenaiService model migration', () => {
  const dummyApiKey = 'test-not-a-real-key';
  let originalApiKey: string | undefined;
  let fetchMock: jest.SpiedFunction<typeof fetch>;

  beforeEach(() => {
    originalApiKey = process.env.OPENAI_API_KEY;
    process.env.OPENAI_API_KEY = dummyApiKey;
    fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('Unexpected HTTP request in unit test'));
  });

  afterEach(() => {
    fetchMock.mockRestore();
    if (originalApiKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = originalApiKey;
  });

  const respondWith = (content: string) => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
        headers: { 'content-type': 'application/json' },
      }),
    );
  };

  const checkRequest = (promptFragments: string[]) => {
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/chat\/completions$/);
    expect(init?.method).toBe('POST');
    const body = JSON.parse(String(init?.body)) as {
      model: string;
      reasoning_effort: string;
      temperature: number;
      messages: { role: string; content: string }[];
    };
    expect(body).toMatchObject({
      model: 'gpt-6-luna',
      reasoning_effort: 'none',
      temperature: 0.3,
    });
    expect(body.messages[0].role).toBe('user');
    for (const fragment of promptFragments) {
      expect(body.messages[0].content).toContain(fragment);
    }
  };

  it('requests a recipe with Luna and preserves the existing recipe JSON', async () => {
    const recipe = {
      title: '두부 양파 덮밥',
      ingredients: [
        { name: '두부', category: '기타' },
        { name: '양파', category: '채소' },
        { name: '밥', category: '기타' },
        { name: '간장', category: '기타' },
        { name: '참기름', category: '기타' },
      ],
      recipe: '1. 양파를 썬다. 2. 두부를 굽는다.',
      cookTimeMin: 15,
      difficulty: '쉬움',
      category: '한식',
    };
    respondWith('```json\n' + JSON.stringify(recipe) + '\n```');
    const result = await new OpenaiService().getRecipe(
      ['두부', '양파'],
      ['두부조림'],
    );
    expect(JSON.parse(result)).toEqual(recipe);
    checkRequest(['- 두부', '- 양파', '- 두부조림']);
  });

  it('requests ordered English image keywords with Luna', async () => {
    respondWith('["slicing onion","searing tofu"]');
    const result = await new OpenaiService().getStepKeywords([
      '양파를 썬다',
      '두부를 굽는다',
    ]);
    expect(result).toEqual(['slicing onion', 'searing tofu']);
    checkRequest(['1. 양파를 썬다', '2. 두부를 굽는다']);
  });

  it('keeps the existing fallback when the returned text has no array', async () => {
    respondWith('not JSON');
    const result = await new OpenaiService().getStepKeywords(['양파를 썬다']);
    expect(result).toEqual(['korean food cooking']);
    checkRequest(['1. 양파를 썬다']);
  });
});
