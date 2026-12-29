import React, { useState, useEffect, useRef, useCallback, useId } from 'react';
import { FaTimes, FaExpandAlt, FaCompressAlt, FaEnvelope } from 'react-icons/fa';
import ReactGA from 'react-ga4';
import { scheduleSessionFinalizeBeacon } from '../utils/sessionBeacon';
import { chatbotConfig, getBackendUrl, normalizeChatbotConfig } from '../utils/chatbotConfig';
import '../styles/Chatbot.css';

const SESSION_STORAGE_KEY = 'chatbot_session_id';
const STATE_STORAGE_KEY = 'chatbot_session_state';

function isValidContactValue(value) {
  const trimmed = value.trim();
  if (!trimmed) return false;
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const linkedinPattern = /^(https?:\/\/)?(www\.)?linkedin\.com\/in\/[A-Za-z0-9_-]+\/?$/i;
  return emailPattern.test(trimmed) || linkedinPattern.test(trimmed);
}

function Chatbot({ isDarkMode, config }) {
  const resolvedConfig = config ? normalizeChatbotConfig(config) : chatbotConfig;
  const maxQuestions = resolvedConfig.maxQuestions;
  const resetWindowHours = resolvedConfig.resetWindowHours;
  const resetWindowMs = resetWindowHours * 60 * 60 * 1000;
  const idleTimeoutMs = resolvedConfig.idleTimeoutMinutes * 60 * 1000;
  const backendUrl = getBackendUrl(resolvedConfig);

  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isOpening, setIsOpening] = useState(false);
  const [showTeaser, setShowTeaser] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      text: `Hi! 👋 I'm Krushnat's portfolio assistant. Ask me about his projects, experience, skills, or blogs. You have ${maxQuestions} questions per ${resetWindowHours} hours.`,
      sender: 'bot'
    }
  ]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [questionsRemaining, setQuestionsRemaining] = useState(maxQuestions);
  const [sessionId, setSessionId] = useState(null);
  const [transcript, setTranscript] = useState([]);
  const [showContactForm, setShowContactForm] = useState(false);
  const [contactSubmitted, setContactSubmitted] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactValue, setContactValue] = useState('');
  const [contactNote, setContactNote] = useState('');
  const [contactTouched, setContactTouched] = useState(false);
  const [contactError, setContactError] = useState('');
  const [isSavingContact, setIsSavingContact] = useState(false);

  const messagesEndRef = useRef(null);
  const isFirstRender = useRef(true);
  const beaconControllerRef = useRef(null);
  const idleTimerRef = useRef(null);
  const lastFinalizedKeyRef = useRef('');

  const inputId = useId();
  const contactNameId = useId();
  const contactValueId = useId();
  const contactHintId = useId();
  const contactErrorId = useId();
  const contactNoteId = useId();

  useEffect(() => {
    if (!isOpening) return undefined;
    const timer = window.setTimeout(() => setIsOpening(false), 1850);
    return () => window.clearTimeout(timer);
  }, [isOpening]);

  // Show the glowing prompt teaser briefly after load unless chat was already opened
  useEffect(() => {
    if (!resolvedConfig.enabled || isOpen) {
      setShowTeaser(false);
      return undefined;
    }

    const showTimer = window.setTimeout(() => setShowTeaser(true), 1800);
    const hideTimer = window.setTimeout(() => setShowTeaser(false), 8200);

    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(hideTimer);
    };
  }, [resolvedConfig.enabled, isOpen]);

  // Initialize session ID and restore active window state if present
  useEffect(() => {
    if (!resolvedConfig.enabled) return;

    const now = Date.now();
    let id = localStorage.getItem(SESSION_STORAGE_KEY);
    let savedState = null;

    try {
      const raw = localStorage.getItem(STATE_STORAGE_KEY);
      if (raw) {
        savedState = JSON.parse(raw);
      }
    } catch (_) {
      savedState = null;
    }

    const configChanged = savedState && savedState.maxQuestions !== maxQuestions;
    if (!id || !savedState || !savedState.resetAt || now > savedState.resetAt || configChanged) {
      if (!id) {
        id = 'user_' + now + '_' + Math.random().toString(36).slice(2, 11);
        localStorage.setItem(SESSION_STORAGE_KEY, id);
      }
      localStorage.setItem(
        STATE_STORAGE_KEY,
        JSON.stringify({
          sessionId: id,
          maxQuestions,
          resetAt: now + resetWindowMs,
          questionsRemaining: maxQuestions,
          contactSubmitted: false,
          transcript: []
        })
      );
      setSessionId(id);
      setQuestionsRemaining(maxQuestions);
      return;
    }

    setSessionId(id);
    if (typeof savedState.questionsRemaining === 'number') {
      setQuestionsRemaining(Math.max(0, Math.min(maxQuestions, savedState.questionsRemaining)));
    }
    if (savedState.contactSubmitted) {
      setContactSubmitted(true);
    }
    if (Array.isArray(savedState.transcript) && savedState.transcript.length > 0) {
      setTranscript(savedState.transcript);
    }
  }, [resolvedConfig.enabled, maxQuestions, resetWindowMs]);

  // Sync session state to localStorage
  useEffect(() => {
    if (!resolvedConfig.enabled || !sessionId) return;
    try {
      const raw = localStorage.getItem(STATE_STORAGE_KEY);
      const existing = raw ? JSON.parse(raw) : null;
      const resetAt = existing?.resetAt && existing.resetAt > Date.now()
        ? existing.resetAt
        : Date.now() + resetWindowMs;

      localStorage.setItem(
        STATE_STORAGE_KEY,
        JSON.stringify({
          sessionId,
          maxQuestions,
          resetAt,
          questionsRemaining,
          contactSubmitted,
          transcript
        })
      );
    } catch (_) {
      // Ignore storage quota errors
    }
  }, [resolvedConfig.enabled, sessionId, maxQuestions, resetWindowMs, questionsRemaining, contactSubmitted, transcript]);

  // Track chat window open/close and virtual pageview
  useEffect(() => {
    if (!resolvedConfig.enabled) return;
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    if (isOpen) {
      ReactGA.event({
        category: 'Chatbot',
        action: 'chat_opened',
        label: 'Portfolio Assistant'
      });

      ReactGA.send({
        hitType: 'pageview',
        page: '/#chat-window',
        title: 'Chat Window - Portfolio Assistant'
      });
    } else {
      ReactGA.event({
        category: 'Chatbot',
        action: 'chat_closed',
        label: 'Portfolio Assistant'
      });
    }
  }, [isOpen, resolvedConfig.enabled]);

  // Scroll smoothly to bottom as messages or inline cards appear
  useEffect(() => {
    if (!resolvedConfig.enabled) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, showContactForm, isLoading, resolvedConfig.enabled]);

  // Schedule unload beacon + idle timer whenever unfinalized Q&As exist
  const triggerIdleFinalize = useCallback(async (currentSessionId, currentTranscript) => {
    if (!currentSessionId || currentTranscript.length === 0) return;
    const finalizeKey = `${currentSessionId}:${currentTranscript.length}:${contactSubmitted}`;
    if (lastFinalizedKeyRef.current === finalizeKey) return;
    lastFinalizedKeyRef.current = finalizeKey;

    if (beaconControllerRef.current) {
      beaconControllerRef.current.abort();
      beaconControllerRef.current = null;
    }

    try {
      await fetch(`${backendUrl}/api/session/finalize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: currentSessionId,
          reason: 'idle_timeout',
          transcriptFallback: currentTranscript
        })
      });
    } catch (_) {
      // Ignore background network failure
    }
  }, [backendUrl, contactSubmitted]);

  useEffect(() => {
    if (!resolvedConfig.enabled || !sessionId || transcript.length === 0) return undefined;

    const finalizeKey = `${sessionId}:${transcript.length}:${contactSubmitted}`;
    if (questionsRemaining <= 0) {
      lastFinalizedKeyRef.current = finalizeKey;
      if (beaconControllerRef.current) {
        beaconControllerRef.current.abort();
        beaconControllerRef.current = null;
      }
      clearTimeout(idleTimerRef.current);
      return undefined;
    }

    if (lastFinalizedKeyRef.current === finalizeKey) {
      return undefined;
    }

    beaconControllerRef.current = scheduleSessionFinalizeBeacon({
      url: `${backendUrl}/api/session/finalize`,
      payload: {
        sessionId,
        reason: 'page_exit',
        transcriptFallback: transcript
      },
      previousController: beaconControllerRef.current,
      activateAfterMs: idleTimeoutMs + 5000
    });

    clearTimeout(idleTimerRef.current);
    idleTimerRef.current = window.setTimeout(() => {
      triggerIdleFinalize(sessionId, transcript);
    }, idleTimeoutMs);

    return () => {
      clearTimeout(idleTimerRef.current);
    };
  }, [resolvedConfig.enabled, backendUrl, sessionId, transcript, questionsRemaining, contactSubmitted, idleTimeoutMs, triggerIdleFinalize]);

  useEffect(() => {
    return () => {
      if (beaconControllerRef.current) {
        beaconControllerRef.current.abort();
      }
      clearTimeout(idleTimerRef.current);
    };
  }, []);

  if (!resolvedConfig.enabled) {
    return null;
  }

  const handleHighlightClick = (targetUrl) => {
    if (!targetUrl) return;
    if (targetUrl.startsWith('#')) {
      const section = document.querySelector(targetUrl);
      if (section) {
        section.scrollIntoView({ behavior: 'smooth' });
      }
      return;
    }
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
  };

  const handleSendMessage = async () => {
    if (questionsRemaining <= 0) {
      ReactGA.event({
        category: 'Chatbot',
        action: 'question_limit_reached'
      });
      return;
    }

    const trimmedInput = inputValue.trim();
    if (!trimmedInput || isLoading) return;

    setIsOpening(false);

    ReactGA.event({
      category: 'Chatbot',
      action: 'message_sent',
      label: 'User Query',
      value: questionsRemaining - 1
    });

    const userMessage = {
      id: `user-${Date.now()}`,
      text: trimmedInput,
      sender: 'user'
    };

    setMessages(prev => [...prev, userMessage]);
    setInputValue('');
    setIsLoading(true);

    try {
      const response = await fetch(`${backendUrl}/api/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: trimmedInput,
          sessionId
        })
      });

      const data = await response.json();

      if (response.ok) {
        ReactGA.event({
          category: 'Chatbot',
          action: 'response_received'
        });

        const nextRemaining = typeof data.remaining === 'number'
          ? data.remaining
          : Math.max(0, questionsRemaining - 1);

        setQuestionsRemaining(nextRemaining);

        const nextTranscriptEntry = {
          qNumber: data.questionCount || transcript.length + 1,
          question: trimmedInput,
          answer: data.response,
          timestamp: new Date().toISOString()
        };
        setTranscript(prev => [...prev, nextTranscriptEntry]);

        const appended = [
          {
            id: `bot-${Date.now()}`,
            text: data.response,
            sender: 'bot'
          }
        ];

        if (data.reminder) {
          appended.push({
            id: `notice-${Date.now()}`,
            sender: 'notice',
            text: data.reminder,
            remainingAtNotice: nextRemaining
          });
        }

        if (data.visitorWrapUp) {
          appended.push({
            id: `wrapup-${Date.now()}`,
            sender: 'wrapup',
            wrapUp: data.visitorWrapUp
          });
        }

        setMessages(prev => [...prev, ...appended]);
      } else {
        console.error('Error from backend:', data, data.error);
        ReactGA.event({
          category: 'Chatbot',
          action: 'error_occurred',
          label: data.error || 'Backend Error'
        });

        if (typeof data.remaining === 'number') {
          setQuestionsRemaining(Math.max(0, Math.min(maxQuestions, data.remaining)));
        }

        if (response.status === 429 && data.code !== 'UPSTREAM_QUOTA') {
          setQuestionsRemaining(0);
          const appended = [
            {
              id: `err-${Date.now()}`,
              text: data.error || `Question limit reached. Please revisit in ${resetWindowHours} hours.`,
              sender: 'bot'
            }
          ];
          if (data.visitorWrapUp) {
            appended.push({
              id: `wrapup-${Date.now()}`,
              sender: 'wrapup',
              wrapUp: data.visitorWrapUp
            });
          }
          setMessages(prev => [...prev, ...appended]);
        } else {
          setMessages(prev => [
            ...prev,
            {
              id: `err-${Date.now()}`,
              text: data.error || 'Sorry, I encountered an error. Please try again.',
              sender: 'bot'
            }
          ]);
        }
      }
    } catch (error) {
      console.error('Error:', error);
      ReactGA.event({
        category: 'Chatbot',
        action: 'connection_error'
      });

      setMessages(prev => [
        ...prev,
        {
          id: `conn-err-${Date.now()}`,
          text: "Sorry, I'm having trouble connecting. Please try again later.",
          sender: 'bot'
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    handleSendMessage();
  };

  // IME-safe Enter-to-submit (guards Safari compositionend ordering via keyCode === 229)
  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (e.nativeEvent?.isComposing || e.keyCode === 229) {
        return;
      }
      handleSendMessage();
    }
  };

  const validateContactField = (value) => {
    if (!value.trim()) {
      return 'Enter your email address or LinkedIn profile URL.';
    }
    if (!isValidContactValue(value)) {
      return 'Use a valid email (you@example.com) or LinkedIn URL (linkedin.com/in/name).';
    }
    return '';
  };

  const handleContactBlur = () => {
    setContactTouched(true);
    setContactError(validateContactField(contactValue));
  };

  const handleContactInputChange = (e) => {
    const val = e.target.value;
    setContactValue(val);
    if (contactTouched) {
      setContactError(validateContactField(val));
    }
  };

  const handleContactSubmit = async (e) => {
    e.preventDefault();
    setContactTouched(true);
    const validationError = validateContactField(contactValue);
    setContactError(validationError);
    if (validationError || isSavingContact) return;

    setIsSavingContact(true);
    try {
      const response = await fetch(`${backendUrl}/api/session/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          name: contactName.trim(),
          contact: contactValue.trim(),
          note: contactNote.trim(),
          transcriptFallback: transcript
        })
      });

      const data = await response.json();
      if (response.ok) {
        setContactSubmitted(true);
        setShowContactForm(false);
        setContactName('');
        setContactValue('');
        setContactNote('');
        setContactTouched(false);
        setContactError('');
        setMessages(prev => [
          ...prev,
          {
            id: `contact-ok-${Date.now()}`,
            text: data.message || 'Thanks! Krushnat has your contact details and will get back to you soon.',
            sender: 'bot'
          }
        ]);
      } else {
        setContactError(data.error || 'Could not save contact details. Please try again.');
      }
    } catch (_) {
      setContactError('Connection error while saving contact details. Please try again.');
    } finally {
      setIsSavingContact(false);
    }
  };

  const isContactInvalid = contactTouched && Boolean(contactError);

  return (
    <div className={`chatbot-container ${isDarkMode ? 'dark-mode' : 'light-mode'}`}>
      <div className="chatbot-launcher-row">
        {!isOpen && showTeaser && (
          <button
            type="button"
            className="chatbot-teaser"
            onClick={() => {
              setShowTeaser(false);
              setIsOpening(true);
              setIsOpen(true);
            }}
          >
            Ask about my work →
          </button>
        )}

        <button
          className={`chatbot-bubble ${isOpen ? 'open' : ''}`}
          onClick={() => {
            setShowTeaser(false);
            if (!isOpen) setIsOpening(true);
            setIsOpen(!isOpen);
          }}
          title="Chat with portfolio assistant"
          aria-label={isOpen ? 'Close portfolio assistant chat' : 'Open portfolio assistant chat'}
        >
          <span>Chat</span>
          {isOpen ? (
            <FaTimes style={{ marginLeft: '5px' }} />
          ) : (
            <span className="chatbot-bubble-dots" aria-hidden="true">
              <i></i><i></i><i></i>
            </span>
          )}
        </button>
      </div>

      {isOpen && (
        <div className={`chatbot-window ${isExpanded ? 'expanded' : ''} ${isDarkMode ? 'dark-mode' : 'light-mode'}`}>
          <div className={`chatbot-header ${isOpening ? 'is-opening' : ''} ${isLoading ? 'is-loading' : ''}`}>
            <div className="chatbot-header-title">
              <h3>Portfolio Assistant</h3>
              <span className="chatbot-quota-pill" title={`Resets every ${resetWindowHours} hours`}>
                {questionsRemaining}/{maxQuestions} left
              </span>
            </div>
            <div className="chatbot-header-actions">
              <button
                type="button"
                className="header-icon-btn resize-btn"
                onClick={() => setIsExpanded(prev => !prev)}
                aria-label={isExpanded ? 'Compact chat window' : 'Expand chat window'}
                title={isExpanded ? 'Compact view' : 'Expand view'}
              >
                {isExpanded ? <FaCompressAlt /> : <FaExpandAlt />}
              </button>
              <button
                type="button"
                className="close-btn"
                onClick={() => setIsOpen(false)}
                aria-label="Close chat"
              >
                <FaTimes />
              </button>
            </div>
          </div>

          <div className="chatbot-messages" aria-live="polite">
            {messages.map(msg => {
              if (msg.sender === 'notice') {
                const countAtNotice = typeof msg.remainingAtNotice === 'number' ? msg.remainingAtNotice : 2;
                return (
                  <div key={msg.id} className="chatbot-card chatbot-notice-card">
                    <div className="chatbot-card-eyebrow">
                      {countAtNotice} question{countAtNotice === 1 ? '' : 's'} remaining
                    </div>
                    <p className="chatbot-card-text">{msg.text}</p>
                    {!contactSubmitted && (
                      <div className="chatbot-card-actions">
                        <button
                          type="button"
                          className="card-action-btn primary"
                          onClick={() => setShowContactForm(true)}
                        >
                          Share Contact Details
                        </button>
                      </div>
                    )}
                  </div>
                );
              }

              if (msg.sender === 'wrapup' && msg.wrapUp) {
                return (
                  <div key={msg.id} className="chatbot-card chatbot-wrapup-card">
                    <div className="chatbot-card-eyebrow">
                      Session Summary · Limit Reached ({maxQuestions}/{maxQuestions})
                    </div>
                    <p className="chatbot-card-text">{msg.wrapUp.summary}</p>
                    {Array.isArray(msg.wrapUp.highlights) && msg.wrapUp.highlights.length > 0 && (
                      <div className="wrapup-highlights">
                        {msg.wrapUp.highlights.map((item, idx) => (
                          <button
                            key={`${msg.id}-hl-${idx}`}
                            type="button"
                            className="wrapup-highlight-link"
                            onClick={() => handleHighlightClick(item.targetUrl)}
                          >
                            <span className="highlight-title">{item.title}</span>
                            {item.reason && <span className="highlight-reason">{item.reason}</span>}
                          </button>
                        ))}
                      </div>
                    )}
                    <p className="chatbot-card-closing">{msg.wrapUp.closingNote}</p>
                    <div className="chatbot-card-actions">
                      {!contactSubmitted && (
                        <button
                          type="button"
                          className="card-action-btn primary"
                          onClick={() => setShowContactForm(true)}
                        >
                          Leave Contact Details
                        </button>
                      )}
                      <a
                        href="mailto:krushnatkhawale@gmail.com"
                        className="card-action-btn secondary"
                      >
                        <FaEnvelope aria-hidden="true" /> Email Krushnat
                      </a>
                    </div>
                  </div>
                );
              }

              return (
                <div key={msg.id} className={`message ${msg.sender}`}>
                  <div className="message-content" style={{ whiteSpace: 'pre-wrap' }}>
                    {msg.text}
                  </div>
                </div>
              );
            })}

            {showContactForm && !contactSubmitted && (
              <form className="chatbot-card chatbot-contact-card" onSubmit={handleContactSubmit} noValidate>
                <div className="chatbot-card-eyebrow">Leave Contact Details</div>
                <div className="contact-field">
                  <label htmlFor={contactNameId}>Name (optional)</label>
                  <input
                    id={contactNameId}
                    type="text"
                    name="name"
                    autoComplete="name"
                    maxLength={80}
                    placeholder="Your name"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                  />
                </div>
                <div className="contact-field">
                  <label htmlFor={contactValueId}>Email or LinkedIn *</label>
                  <span id={contactHintId} className="contact-hint">
                    Format: you@example.com or linkedin.com/in/yourname
                  </span>
                  <input
                    id={contactValueId}
                    type="text"
                    name="contact"
                    autoComplete="email"
                    required
                    maxLength={160}
                    placeholder="you@company.com"
                    value={contactValue}
                    onChange={handleContactInputChange}
                    onBlur={handleContactBlur}
                    className={isContactInvalid ? 'user-invalid-fallback' : ''}
                    aria-invalid={isContactInvalid ? 'true' : 'false'}
                    aria-describedby={isContactInvalid ? `${contactHintId} ${contactErrorId}` : contactHintId}
                  />
                  {isContactInvalid && (
                    <div id={contactErrorId} className="contact-error-msg">
                      <span role="img" aria-label="Error">❌</span> {contactError}
                    </div>
                  )}
                </div>
                <div className="contact-field">
                  <label htmlFor={contactNoteId}>Note (optional)</label>
                  <input
                    id={contactNoteId}
                    type="text"
                    maxLength={300}
                    placeholder="Role, project, or question..."
                    value={contactNote}
                    onChange={(e) => setContactNote(e.target.value)}
                  />
                </div>
                <div className="chatbot-card-actions">
                  <button
                    type="submit"
                    className="card-action-btn primary"
                    disabled={isSavingContact}
                  >
                    {isSavingContact ? 'Saving...' : 'Send Details'}
                  </button>
                  <button
                    type="button"
                    className="card-action-btn secondary"
                    onClick={() => setShowContactForm(false)}
                    disabled={isSavingContact}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {isLoading && (
              <div className="message bot">
                <div className="message-content typing">
                  <span></span><span></span><span></span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <form className="chatbot-input-area" onSubmit={handleFormSubmit}>
            <div className="questions-counter-row">
              <div className="questions-counter">
                Questions remaining: <span>{questionsRemaining}</span>
                <span className="reset-window-note"> · resets every {resetWindowHours}h</span>
              </div>
              {!contactSubmitted && !showContactForm && (transcript.length > 0 || messages.length > 1) && (
                <button
                  type="button"
                  className="inline-contact-trigger"
                  onClick={() => setShowContactForm(true)}
                >
                  Leave contact
                </button>
              )}
            </div>
            <div className="input-wrapper">
              <label htmlFor={inputId} className="visually-hidden">
                Ask a question
              </label>
              <textarea
                id={inputId}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  questionsRemaining > 0
                    ? 'Ask me anything...'
                    : `${maxQuestions}-question limit reached. Share contact details or revisit in ${resetWindowHours} hours!`
                }
                disabled={questionsRemaining <= 0 || isLoading}
                rows="2"
              />
              <button
                type="submit"
                disabled={!inputValue.trim() || isLoading || questionsRemaining <= 0}
                className="send-btn"
                title="Send message"
              >
                Send
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default Chatbot;
