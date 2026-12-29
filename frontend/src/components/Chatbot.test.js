import { act, fireEvent, render, screen } from '@testing-library/react';
import Chatbot from './Chatbot';
import {
  normalizeChatbotConfig,
  wakeBackendOnInitialLoad,
  resetWakeAttemptForTest
} from '../utils/chatbotConfig';

jest.mock('react-ga4', () => ({
  initialize: jest.fn(),
  send: jest.fn(),
  event: jest.fn(),
}));

beforeEach(() => {
  localStorage.clear();
  Element.prototype.scrollIntoView = jest.fn();
  resetWakeAttemptForTest();
  jest.restoreAllMocks();
});

afterEach(() => {
  jest.useRealTimers();
});

test('opens the assistant from its accessible chat button with 5-question limit', () => {
  render(<Chatbot isDarkMode={false} />);

  fireEvent.click(screen.getByRole('button', { name: 'Open portfolio assistant chat' }));

  expect(screen.getByRole('heading', { name: 'Portfolio Assistant' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Close portfolio assistant chat' })).toHaveClass('open');
  expect(document.querySelector('.chatbot-header')).toHaveClass('is-opening');
  expect(screen.getByText('5/5 left')).toBeInTheDocument();
});

test('hides the entire chat box when externalized config sets enabled=false', () => {
  render(<Chatbot isDarkMode={false} config={{ enabled: false }} />);
  expect(screen.queryByRole('button', { name: 'Open portfolio assistant chat' })).not.toBeInTheDocument();
});

test('wakes backend once on initial load via /health when enabled', () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn(() => Promise.resolve({ ok: true }));

  wakeBackendOnInitialLoad(normalizeChatbotConfig({ enabled: true, wakeBackendOnLoad: true }));
  wakeBackendOnInitialLoad(normalizeChatbotConfig({ enabled: true, wakeBackendOnLoad: true }));

  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(global.fetch.mock.calls[0][0]).toMatch(/\/health$/);

  resetWakeAttemptForTest();
  wakeBackendOnInitialLoad(normalizeChatbotConfig({ enabled: false, wakeBackendOnLoad: true }));
  expect(global.fetch).toHaveBeenCalledTimes(1);

  global.fetch = originalFetch;
});

test('keeps the header glow active while a reply is pending', async () => {
  const originalFetch = global.fetch;
  let resolveResponse;
  global.fetch = jest.fn(() => new Promise((resolve) => {
    resolveResponse = resolve;
  }));
  render(<Chatbot isDarkMode={false} />);

  fireEvent.click(screen.getByRole('button', { name: 'Open portfolio assistant chat' }));
  fireEvent.change(screen.getByPlaceholderText('Ask me anything...'), {
    target: { value: 'What technologies do you use?' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));

  expect(document.querySelector('.chatbot-header')).toHaveClass('is-loading');

  await act(async () => {
    resolveResponse({
      ok: true,
      json: async () => ({ response: 'Java and Spring Boot', remaining: 4, questionCount: 1 }),
    });
  });

  expect(await screen.findByText('Java and Spring Boot')).toBeInTheDocument();
  expect(document.querySelector('.chatbot-header')).not.toHaveClass('is-loading');
  expect(screen.getByText('4/5 left')).toBeInTheDocument();
  global.fetch = originalFetch;
});

test('toggles expanded chat window size cleanly', () => {
  render(<Chatbot isDarkMode={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Open portfolio assistant chat' }));

  const expandBtn = screen.getByRole('button', { name: 'Expand chat window' });
  fireEvent.click(expandBtn);
  expect(document.querySelector('.chatbot-window')).toHaveClass('expanded');

  fireEvent.click(screen.getByRole('button', { name: 'Compact chat window' }));
  expect(document.querySelector('.chatbot-window')).not.toHaveClass('expanded');
});

test('shows reminder when 2 questions remain, validates inline contact form, and submits without using quota', async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        response: 'UBS batch architecture answer',
        remaining: 2,
        questionCount: 3,
        reminder: '2 questions remaining in this session. Leave your contact details or visit again in 3 hours.',
      }),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        saved: true,
        message: 'Thanks! Krushnat has your contact details and will get back to you soon.',
      }),
    });

  render(<Chatbot isDarkMode={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Open portfolio assistant chat' }));

  fireEvent.change(screen.getByPlaceholderText('Ask me anything...'), {
    target: { value: 'Tell me about UBS work' },
  });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  });

  expect(await screen.findByText('2 questions remaining')).toBeInTheDocument();
  expect(screen.getByText('2/5 left')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Share Contact Details' }));

  const contactInput = screen.getByLabelText('Email or LinkedIn *');
  fireEvent.change(contactInput, { target: { value: 'invalid-contact' } });
  fireEvent.blur(contactInput);

  expect(screen.getByText(/Use a valid email/)).toBeInTheDocument();
  expect(contactInput).toHaveAttribute('aria-invalid', 'true');

  fireEvent.change(contactInput, { target: { value: 'recruiter@company.com' } });
  fireEvent.change(screen.getByLabelText('Name (optional)'), { target: { value: 'Aarav' } });

  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Send Details' }));
  });

  expect(await screen.findByText('Thanks! Krushnat has your contact details and will get back to you soon.')).toBeInTheDocument();
  expect(screen.getByText('2/5 left')).toBeInTheDocument();
  expect(global.fetch).toHaveBeenCalledTimes(2);
  expect(global.fetch.mock.calls[1][0]).toMatch(/\/api\/session\/contact$/);
  global.fetch = originalFetch;
});

test('renders visitor wrap-up card when 5-question quota is reached', async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn().mockResolvedValueOnce({
    ok: true,
    json: async () => ({
      response: 'Here is the final project answer.',
      remaining: 0,
      questionCount: 5,
      visitorWrapUp: {
        summary: 'You explored Krushnat’s Java and Spring AI projects.',
        highlights: [
          { title: 'Featured Projects', reason: 'Spring Boot & React builds', targetUrl: '#projects' },
        ],
        closingNote: 'Share your contact details or visit again in 3 hours.',
      },
    }),
  });

  render(<Chatbot isDarkMode={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Open portfolio assistant chat' }));

  fireEvent.change(screen.getByPlaceholderText('Ask me anything...'), {
    target: { value: 'Tell me about his projects' },
  });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  });

  expect(await screen.findByText('Session Summary · Limit Reached (5/5)')).toBeInTheDocument();
  expect(screen.getByText('You explored Krushnat’s Java and Spring AI projects.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Featured Projects/ })).toBeInTheDocument();
  expect(screen.getByPlaceholderText(/5-question limit reached/)).toBeDisabled();
  global.fetch = originalFetch;
});

test('triggers idle finalization after 10 minutes of inactivity', async () => {
  jest.useFakeTimers();
  const originalFetch = global.fetch;
  global.fetch = jest.fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        response: 'Java backend reply',
        remaining: 4,
        questionCount: 1,
      }),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ finalized: true, triggerReason: 'idle_timeout' }),
    });

  render(<Chatbot isDarkMode={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Open portfolio assistant chat' }));

  fireEvent.change(screen.getByPlaceholderText('Ask me anything...'), {
    target: { value: 'What is his stack?' },
  });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  });

  await act(async () => {
    jest.advanceTimersByTime(10 * 60 * 1000);
  });

  const finalizeCall = global.fetch.mock.calls.find(([url]) => url.endsWith('/api/session/finalize'));
  expect(finalizeCall).toBeDefined();
  const parsedBody = JSON.parse(finalizeCall[1].body);
  expect(parsedBody.reason).toBe('idle_timeout');
  expect(parsedBody.transcriptFallback).toHaveLength(1);
  global.fetch = originalFetch;
});

test('keeps remaining quota intact and offers Leave contact on upstream Gemini 503 error', async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn().mockResolvedValueOnce({
    ok: false,
    status: 503,
    json: async () => ({
      code: 'UPSTREAM_OVERLOADED',
      remaining: 5,
      error: "Looks like Gemini is stuck in rush-hour traffic right now (high server demand). Good news: this question didn't count against your limit—try again in a few seconds, or check out Krushnat's projects in the meantime!"
    }),
  });

  render(<Chatbot isDarkMode={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Open portfolio assistant chat' }));

  fireEvent.change(screen.getByPlaceholderText('Ask me anything...'), {
    target: { value: 'Hey' },
  });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  });

  expect(await screen.findByText(/stuck in rush-hour traffic/)).toBeInTheDocument();
  expect(screen.getByText('5/5 left')).toBeInTheDocument();
  expect(screen.getByPlaceholderText('Ask me anything...')).not.toBeDisabled();
  expect(screen.getByRole('button', { name: 'Leave contact' })).toBeInTheDocument();
  global.fetch = originalFetch;
});

test('shows glowing prompt teaser briefly on load and opens chat when clicked', () => {
  jest.useFakeTimers();
  render(<Chatbot isDarkMode={false} />);

  expect(screen.queryByRole('button', { name: 'Ask about my work →' })).not.toBeInTheDocument();

  act(() => {
    jest.advanceTimersByTime(1800);
  });

  const teaserBtn = screen.getByRole('button', { name: 'Ask about my work →' });
  expect(teaserBtn).toBeInTheDocument();

  fireEvent.click(teaserBtn);

  expect(screen.getByRole('heading', { name: 'Portfolio Assistant' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Ask about my work →' })).not.toBeInTheDocument();
});
