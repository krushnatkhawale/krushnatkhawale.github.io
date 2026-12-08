import { act, fireEvent, render, screen } from '@testing-library/react';
import Chatbot from './Chatbot';

jest.mock('react-ga4', () => ({
  initialize: jest.fn(),
  send: jest.fn(),
  event: jest.fn(),
}));

beforeEach(() => {
  localStorage.clear();
  Element.prototype.scrollIntoView = jest.fn();
  jest.restoreAllMocks();
});

afterEach(() => {
  jest.useRealTimers();
});

test('opens the assistant from its accessible chat button', () => {
  render(<Chatbot isDarkMode={false} />);

  fireEvent.click(screen.getByRole('button', { name: 'Open portfolio assistant chat' }));

  expect(screen.getByRole('heading', { name: 'Portfolio Assistant' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Close portfolio assistant chat' })).toHaveClass('open');
  expect(document.querySelector('.chatbot-header')).toHaveClass('is-opening');
  expect(screen.getByText('7/7 left')).toBeInTheDocument();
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
      json: async () => ({ response: 'Java and Spring Boot', remaining: 6, questionCount: 1 }),
    });
  });

  expect(await screen.findByText('Java and Spring Boot')).toBeInTheDocument();
  expect(document.querySelector('.chatbot-header')).not.toHaveClass('is-loading');
  expect(screen.getByText('6/7 left')).toBeInTheDocument();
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

test('shows Q5 reminder, validates inline contact form after interaction, and submits without using quota', async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        response: 'UBS batch architecture answer',
        remaining: 2,
        questionCount: 5,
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
  expect(screen.getByText('2/7 left')).toBeInTheDocument();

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
  expect(screen.getByText('2/7 left')).toBeInTheDocument();
  expect(global.fetch).toHaveBeenCalledTimes(2);
  expect(global.fetch.mock.calls[1][0]).toMatch(/\/api\/session\/contact$/);
  global.fetch = originalFetch;
});

test('renders visitor wrap-up card when 7-question quota is reached', async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn().mockResolvedValueOnce({
    ok: true,
    json: async () => ({
      response: 'Here is the final project answer.',
      remaining: 0,
      questionCount: 7,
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

  expect(await screen.findByText('Session Summary · Limit Reached (7/7)')).toBeInTheDocument();
  expect(screen.getByText('You explored Krushnat’s Java and Spring AI projects.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Featured Projects/ })).toBeInTheDocument();
  expect(screen.getByPlaceholderText(/7-question limit reached/)).toBeDisabled();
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
        remaining: 6,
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
