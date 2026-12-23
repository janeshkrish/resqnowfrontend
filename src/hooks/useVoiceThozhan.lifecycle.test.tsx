import {act, renderHook} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {useVoiceThozhan} from './useVoiceThozhan';
import {ownModel, readOpening, readReply, type OwnModel} from '@/lib/voice/understanding';
import {speak} from '@/lib/voice/speech';

vi.mock('@/lib/voice/understanding', () => ({ownModel: vi.fn(), readOpening: vi.fn(), readReply: vi.fn()}));
vi.mock('@/lib/voice/speech', () => ({
  explainMicError: vi.fn(), listen: vi.fn(), prepareSpeech: vi.fn(),
  setNaturalVoice: vi.fn(), silence: vi.fn(), speak: vi.fn().mockResolvedValue(undefined),
  speechReady: vi.fn().mockResolvedValue(undefined), unlockAudio: vi.fn(),
}));
const visibility = (value: string) => {
  Object.defineProperty(document, 'visibilityState', {configurable:true, value});
  document.dispatchEvent(new Event('visibilitychange'));
};
const model = {} as OwnModel;
beforeEach(() => {
  vi.useFakeTimers(); visibility('visible');
  vi.mocked(ownModel).mockResolvedValue(null);
  vi.mocked(readOpening).mockReturnValue({}); vi.mocked(readReply).mockReturnValue(null);
});
afterEach(() => {vi.useRealTimers(); vi.clearAllMocks(); visibility('visible');});

it('does not start a queued prompt after the app is hidden and reopened', async () => {
  const hook = renderHook(() => useVoiceThozhan({garage:[], onHandoff:vi.fn()}));
  let turn: Promise<void>;
  act(() => {turn = hook.result.current.handleInput('My car battery is dead', 'typed');});
  act(() => {visibility('hidden'); visibility('visible');});
  await act(async () => {await vi.advanceTimersByTimeAsync(10000); await turn;});
  expect(speak).not.toHaveBeenCalled();
  expect(hook.result.current.busy).toBe(false);
  hook.unmount();
});

it('ignores a reading that comes after the app was hidden and a new turn started', async () => {
  let resolve!: (value: OwnModel) => void;
  vi.mocked(ownModel).mockReset().mockResolvedValueOnce(null).mockReturnValueOnce(new Promise(r => {resolve=r;})).mockResolvedValue(null);
  vi.mocked(readOpening).mockReturnValue({service:'towing',family:'car'});
  const hook = renderHook(() => useVoiceThozhan({garage:[], onHandoff:vi.fn()}));
  let old: Promise<void>;
  act(() => {old = hook.result.current.handleInput('Vandi odala, help pannunga', 'typed');});
  act(() => {visibility('hidden'); visibility('visible');});
  let current: Promise<void>;
  act(() => {current = hook.result.current.handleInput('My bike has a puncture', 'typed');});
  await act(async () => {
    resolve(model);
    await vi.advanceTimersByTimeAsync(10000);
    await Promise.all([old,current]);
  });
  expect(hook.result.current.draft.service).toBe('flat-tire');
  expect(hook.result.current.draft.family).toBe('bike');
  hook.unmount();
});

it('asks for clarification when a later answer describes conflicting vehicle types', async () => {
  const hook = renderHook(() => useVoiceThozhan({garage:[], onHandoff:vi.fn()}));
  let first: Promise<void>;
  act(() => {first = hook.result.current.handleInput('My car battery is dead', 'typed');});
  await act(async () => {await vi.advanceTimersByTimeAsync(10000); await first;});
  let correction: Promise<void>;
  act(() => {correction = hook.result.current.handleInput('car or bike', 'typed');});
  await act(async () => {await vi.advanceTimersByTimeAsync(10000); await correction;});
  expect(hook.result.current.draft.family).toBeNull();
  expect(hook.result.current.step?.kind).toBe('family');
  hook.unmount();
});

it('processes a resumed description after hiding before the first question', async () => {
  const hook = renderHook(() => useVoiceThozhan({garage:[], onHandoff:vi.fn()}));
  let first: Promise<void>;
  act(() => {first = hook.result.current.handleInput('My car battery is dead', 'typed');});
  act(() => {visibility('hidden'); visibility('visible');});
  await act(async () => {await vi.advanceTimersByTimeAsync(10000); await first;});
  expect(hook.result.current.step).toBeNull();
  let resumed: Promise<void>;
  act(() => {resumed = hook.result.current.handleInput('Actually my bike has a puncture near the bus stop', 'typed');});
  await act(async () => {await vi.advanceTimersByTimeAsync(10000); await resumed;});
  expect(hook.result.current.draft.service).toBe('flat-tire');
  expect(hook.result.current.draft.family).toBe('bike');
  hook.unmount();
});

/** Says something and waits until Thozhan has finished replying. */
async function tell(hook: {result: {current: ReturnType<typeof useVoiceThozhan>}}, words: string) {
  let turn: Promise<void>;
  act(() => {turn = hook.result.current.handleInput(words, 'typed');});
  await act(async () => {await vi.advanceTimersByTimeAsync(15000); await turn;});
}
const lines = (hook: {result: {current: ReturnType<typeof useVoiceThozhan>}}) => hook.result.current.turns.flatMap((turn) => turn.who === 'thozhan' ? [turn] : []);

it('a danger said while another question is open becomes an emergency, with the number to call first', async () => {
  const hook = renderHook(() => useVoiceThozhan({garage:[], onHandoff:vi.fn()}));
  await tell(hook, 'Honda Shine puncture aayiduchu');
  const before = lines(hook).length;
  await tell(hook, 'the bike is on fire');
  expect(hook.result.current.draft.service).toBe('sos');
  expect(lines(hook)[before].call).toBe('112');
  expect(hook.result.current.step).toEqual({kind:'question', id:'hurt'});
  hook.unmount();
});

it('stops repeating a question it cannot read, and offers the buttons instead', async () => {
  const hook = renderHook(() => useVoiceThozhan({garage:[], onHandoff:vi.fn()}));
  await tell(hook, 'Honda Shine puncture aayiduchu');
  const step = hook.result.current.step;
  await tell(hook, 'blah blah');
  expect(lines(hook).slice(-2)[0].line).toMatchObject({key:'again'});
  await tell(hook, 'blah blah blah');
  expect(lines(hook).slice(-1)[0].line).toMatchObject({key:'tapHelp'});
  expect(hook.result.current.step).toEqual(step);
  hook.unmount();
});

it('answers a question about the price and asks again, without taking it as an answer', async () => {
  const hook = renderHook(() => useVoiceThozhan({garage:[], onHandoff:vi.fn()}));
  await tell(hook, 'Honda Shine puncture aayiduchu');
  const {step, draft} = hook.result.current;
  await tell(hook, 'How much will it cost?');
  expect(lines(hook).slice(-2)[0].line).toMatchObject({key:'aboutCost'});
  expect(hook.result.current.step).toEqual(step);
  expect(hook.result.current.draft).toEqual(draft);
  hook.unmount();
});

describe("Thozhan's own model", () => {
  it('fills only what the words left out, and the same words are then read for the answers', async () => {
    vi.mocked(ownModel).mockResolvedValue(model);
    vi.mocked(readOpening).mockReturnValue({service:'flat-tire', family:'bike'});
    const hook = renderHook(() => useVoiceThozhan({garage:[], onHandoff:vi.fn()}));
    await tell(hook, 'pinnadi pakkam ukkandhuduchu, tubeless');
    expect(hook.result.current.draft).toMatchObject({service:'flat-tire', family:'bike', answers:{tyretype:'tubeless'}});
    hook.unmount();
  });

  it('is not asked when the words already say it all, and never when somebody is in danger', async () => {
    vi.mocked(ownModel).mockResolvedValue(model);
    vi.mocked(readOpening).mockReturnValue({service:'towing', family:'car'});
    const hook = renderHook(() => useVoiceThozhan({garage:[], onHandoff:vi.fn()}));
    await tell(hook, 'My bike has a puncture');
    expect(readOpening).not.toHaveBeenCalled();
    hook.unmount();
    const danger = renderHook(() => useVoiceThozhan({garage:[], onHandoff:vi.fn()}));
    await tell(danger, 'My friend is bleeding, please come');
    expect(readOpening).not.toHaveBeenCalled();
    expect(danger.result.current.draft.service).toBe('sos');
    danger.unmount();
  });

  it('reads an answer the rules missed, for the question that was asked', async () => {
    vi.mocked(ownModel).mockResolvedValue(model);
    vi.mocked(readReply).mockReturnValue('tubeless');
    const hook = renderHook(() => useVoiceThozhan({garage:[], onHandoff:vi.fn()}));
    await tell(hook, 'Honda Shine puncture aayiduchu');
    const question = hook.result.current.step;
    await tell(hook, 'blah blah, back tyre');
    expect(vi.mocked(readReply).mock.calls[0][3]).toBe(question?.kind === 'question' ? question.id : '');
    expect(hook.result.current.draft.answers.tyretype).toBe('tubeless');
    expect(hook.result.current.draft.answers.tyre).toEqual(['rear']); // said in the same breath
    hook.unmount();
  });

  it('a model that never arrives holds nobody up: Thozhan asks after a moment', async () => {
    vi.mocked(ownModel).mockReturnValue(new Promise(() => {}));
    const hook = renderHook(() => useVoiceThozhan({garage:[], onHandoff:vi.fn()}));
    await tell(hook, 'Vandi enna aachunu theriyala');
    expect(hook.result.current.busy).toBe(false);
    expect(lines(hook).length).toBeGreaterThan(0);
    hook.unmount();
  });
});
