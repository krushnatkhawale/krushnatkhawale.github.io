import { act, fireEvent, render, screen } from '@testing-library/react';
import Chatbot from './Chatbot';

jest.mock('react-ga4', () => ({
  initialize: jest.fn(),
  send: jest.fn(),
  event: jest.fn(),
}));

test('opens the assistant from its accessible chat button', () => {
  Element.prototype.scrollIntoView = jest.fn();
  render(<Chatbot isDarkMode={false} />);

  fireEvent.click(screen.getByRole('button', { name: 'Open portfolio assistant chat' }));

  expect(screen.getByRole('heading', { name: 'Portfolio Assistant' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Close portfolio assistant chat' })).toHaveClass('open');
  expect(document.querySelector('.chatbot-header')).toHaveClass('is-opening');
  expect(screen.getByRole('button', { name: 'Close portfolio assistant chat' })).toBeInTheDocument();
});

test('keeps the header glow active while a reply is pending', async () => {
  Element.prototype.scrollIntoView = jest.fn();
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
      json: async () => ({ response: 'Java and Spring Boot' }),
    });
  });

  expect(await screen.findByText('Java and Spring Boot')).toBeInTheDocument();
  expect(document.querySelector('.chatbot-header')).not.toHaveClass('is-loading');
  global.fetch = originalFetch;
});
