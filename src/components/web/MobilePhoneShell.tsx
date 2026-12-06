import React, { type CSSProperties, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

type KeyboardPage = 'alpha' | 'symbols' | 'numpad';
type ShiftMode = 'off' | 'once' | 'caps';
type KeyboardPreference = 'auto' | 'always' | 'hidden';
type EditableElement = HTMLInputElement | HTMLTextAreaElement;

interface MobilePhoneShellProps {
  children: ReactNode;
}

const IGNORED_INPUT_TYPES = new Set([
  'checkbox',
  'radio',
  'file',
  'submit',
  'button',
  'reset',
  'hidden',
  'range',
  'color',
  'image',
]);

const ALPHA_ROWS: readonly (readonly string[])[] = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
];

const SYMBOL_ROWS: readonly (readonly string[])[] = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['@', '#', '$', '_', '&', '-', '+', '(', ')', '/'],
  ['=', '*', '"', "'", ':', ';', '!', '?'],
];

const NUMPAD_ROWS: readonly (readonly string[])[] = [
  ['1', '2', '3', 'BACKSPACE'],
  ['4', '5', '6', 'CLEAR'],
  ['7', '8', '9', '.'],
  ['ABC', '0', '000', 'DONE'],
];

const EMAIL_QUICK_CHIPS = ['@gmail.com', '@yahoo.com', '.com', '.co.id', '_'] as const;

function isEditableElement(target: EventTarget | null): target is EditableElement {
  if (typeof window === 'undefined' || !target) return false;
  if (target instanceof HTMLTextAreaElement) {
    return !target.disabled && !target.readOnly;
  }
  if (target instanceof HTMLInputElement) {
    const type = (target.type || 'text').toLowerCase();
    return !target.disabled && !target.readOnly && !IGNORED_INPUT_TYPES.has(type);
  }
  return false;
}

function detectInputKind(el: EditableElement): {
  page: KeyboardPage;
  isEmail: boolean;
  isPassword: boolean;
  isMultiline: boolean;
  label: string;
} {
  const type = el instanceof HTMLInputElement ? (el.type || 'text').toLowerCase() : 'text';
  const inputMode = (el.inputMode || el.getAttribute('inputmode') || '').toLowerCase();
  const placeholder = el.placeholder || '';
  const lowerPlaceholder = placeholder.toLowerCase();

  const isNumeric =
    inputMode === 'numeric' ||
    inputMode === 'decimal' ||
    type === 'number' ||
    type === 'tel';

  const isEmail =
    type === 'email' ||
    inputMode === 'email' ||
    lowerPlaceholder.includes('email');

  const isPassword = type === 'password';
  const isMultiline = el instanceof HTMLTextAreaElement;

  return {
    page: isNumeric ? 'numpad' : 'alpha',
    isEmail,
    isPassword,
    isMultiline,
    label: placeholder || (isEmail ? 'Email' : isPassword ? 'Password' : isNumeric ? 'Angka' : 'Ketik teks'),
  };
}

function getSafeSelection(el: EditableElement): [number, number] {
  try {
    const start = el.selectionStart;
    const end = el.selectionEnd;
    if (typeof start === 'number' && typeof end === 'number') {
      return [start, end];
    }
  } catch {
    // Some HTML input types (such as email/number in Chromium) do not expose selectionStart.
  }
  const len = el.value.length;
  return [len, len];
}

function writeReactInputValue(el: EditableElement, nextValue: string, nextCaret: number) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
  const valueSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (valueSetter) {
    valueSetter.call(el, nextValue);
  } else {
    el.value = nextValue;
  }

  if (document.activeElement !== el) {
    el.focus({ preventScroll: true });
  }

  try {
    el.setSelectionRange(nextCaret, nextCaret);
  } catch {
    // Safe fallback when input type disallows selection range mutation.
  }

  el.dispatchEvent(new Event('input', { bubbles: true }));
}

function formatStatusClock(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function WebPhoneShellImpl({ children }: MobilePhoneShellProps) {
  const [isPhoneViewportEligible, setIsPhoneViewportEligible] = useState(false);
  const [shellModeEnabled, setShellModeEnabled] = useState(true);
  const [keyboardPref, setKeyboardPref] = useState<KeyboardPreference>('auto');

  const [focusedEl, setFocusedEl] = useState<EditableElement | null>(null);
  const [isPortalInput, setIsPortalInput] = useState(false);
  const [keyboardPage, setKeyboardPage] = useState<KeyboardPage>('alpha');
  const [shiftMode, setShiftMode] = useState<ShiftMode>('off');
  const [inputMeta, setInputMeta] = useState({
    isEmail: false,
    isPassword: false,
    isMultiline: false,
    label: 'Ketik teks',
    preview: '',
  });
  const [pressedKey, setPressedKey] = useState<string | null>(null);
  const [clockText, setClockText] = useState('09:41');

  const phoneBodyRef = useRef<HTMLDivElement | null>(null);
  const keyboardRef = useRef<HTMLDivElement | null>(null);
  const blurTimerRef = useRef<number | null>(null);
  const activeInputRef = useRef<EditableElement | null>(null);

  useEffect(() => {
    activeInputRef.current = focusedEl;
  }, [focusedEl]);

  // Detect desktop web vs real phone / narrow screen, and keep status clock fresh.
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const updateViewportEligibility = () => {
      const wideEnough = window.innerWidth >= 640;
      const isCoarseOnly =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse) and (hover: none)').matches &&
        window.innerWidth < 900;
      setIsPhoneViewportEligible(wideEnough && !isCoarseOnly);
    };

    updateViewportEligibility();
    setClockText(formatStatusClock());

    window.addEventListener('resize', updateViewportEligibility);
    const clockInterval = window.setInterval(() => {
      setClockText(formatStatusClock());
    }, 15000);

    return () => {
      window.removeEventListener('resize', updateViewportEligibility);
      window.clearInterval(clockInterval);
    };
  }, []);

  const showPhoneFrame = isPhoneViewportEligible && shellModeEnabled;

  // Reset desktop page overflow cleanly when phone shell is active.
  useEffect(() => {
    if (typeof document === 'undefined' || !showPhoneFrame) return;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
    };
  }, [showPhoneFrame]);

  const syncMetaFromInput = useCallback((el: EditableElement) => {
    const meta = detectInputKind(el);
    setInputMeta({
      isEmail: meta.isEmail,
      isPassword: meta.isPassword,
      isMultiline: meta.isMultiline,
      label: meta.label,
      preview: meta.isPassword ? '•'.repeat(Math.min(el.value.length, 16)) : el.value,
    });
  }, []);

  // Track global focusin/focusout/input events across screens and modals.
  useEffect(() => {
    if (typeof document === 'undefined' || !isPhoneViewportEligible) return;

    const handleFocusIn = (event: FocusEvent) => {
      if (blurTimerRef.current !== null) {
        window.clearTimeout(blurTimerRef.current);
        blurTimerRef.current = null;
      }

      if (!isEditableElement(event.target)) return;
      const el = event.target;
      const meta = detectInputKind(el);
      const insidePhoneBody = Boolean(phoneBodyRef.current?.contains(el));

      setFocusedEl(el);
      setIsPortalInput(!insidePhoneBody);
      setKeyboardPage(meta.page);
      setShiftMode('off');
      setInputMeta({
        isEmail: meta.isEmail,
        isPassword: meta.isPassword,
        isMultiline: meta.isMultiline,
        label: meta.label,
        preview: meta.isPassword ? '•'.repeat(Math.min(el.value.length, 16)) : el.value,
      });

      // Wait briefly for the keyboard layout resize, then ensure the active input stays visible vertically.
      window.setTimeout(() => {
        try {
          el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
        } catch {
          // Ignore scrollIntoView errors on detached elements.
        }
      }, 70);
    };

    const handleFocusOut = () => {
      if (blurTimerRef.current !== null) {
        window.clearTimeout(blurTimerRef.current);
      }
      blurTimerRef.current = window.setTimeout(() => {
        const current = document.activeElement;
        if (keyboardRef.current?.contains(current)) return;
        if (isEditableElement(current)) return;
        setFocusedEl(null);
      }, 90);
    };

    const handleNativeInput = (event: Event) => {
      if (event.target === activeInputRef.current && isEditableElement(event.target)) {
        syncMetaFromInput(event.target);
      }
    };

    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
    document.addEventListener('input', handleNativeInput, true);

    return () => {
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
      document.removeEventListener('input', handleNativeInput, true);
      if (blurTimerRef.current !== null) {
        window.clearTimeout(blurTimerRef.current);
      }
    };
  }, [isPhoneViewportEligible, syncMetaFromInput]);

  const ensureActiveInput = useCallback((): EditableElement | null => {
    const current = activeInputRef.current;
    if (current && document.contains(current) && isEditableElement(current)) {
      return current;
    }

    const scope = phoneBodyRef.current ?? document;
    const candidates = Array.from(scope.querySelectorAll('input, textarea'));
    const firstEditable = candidates.find((node): node is EditableElement => isEditableElement(node));
    if (firstEditable) {
      firstEditable.focus();
      setFocusedEl(firstEditable);
      syncMetaFromInput(firstEditable);
      return firstEditable;
    }
    return null;
  }, [syncMetaFromInput]);

  const flashKey = useCallback((id: string) => {
    setPressedKey(id);
    window.setTimeout(() => {
      setPressedKey((prev) => (prev === id ? null : prev));
    }, 110);
  }, []);

  const handleInsertText = useCallback(
    (rawText: string) => {
      const el = ensureActiveInput();
      if (!el) return;

      const textToInsert =
        keyboardPage === 'alpha' && shiftMode !== 'off' ? rawText.toUpperCase() : rawText;

      const currentVal = el.value ?? '';
      const [start, end] = getSafeSelection(el);
      const maxLength = el.maxLength > 0 ? el.maxLength : Number.POSITIVE_INFINITY;

      const before = currentVal.slice(0, start);
      const after = currentVal.slice(end);
      const available = maxLength - (before.length + after.length);
      if (available <= 0) return;

      const clipped = textToInsert.slice(0, available);
      const nextVal = before + clipped + after;
      const nextCaret = start + clipped.length;

      writeReactInputValue(el, nextVal, nextCaret);
      syncMetaFromInput(el);

      if (keyboardPage === 'alpha' && shiftMode === 'once') {
        setShiftMode('off');
      }
    },
    [ensureActiveInput, keyboardPage, shiftMode, syncMetaFromInput]
  );

  const handleBackspace = useCallback(() => {
    const el = ensureActiveInput();
    if (!el) return;

    const currentVal = el.value ?? '';
    if (!currentVal.length) return;

    const [start, end] = getSafeSelection(el);
    let nextVal = currentVal;
    let nextCaret = start;

    if (start !== end) {
      nextVal = currentVal.slice(0, start) + currentVal.slice(end);
      nextCaret = start;
    } else if (start > 0) {
      nextVal = currentVal.slice(0, start - 1) + currentVal.slice(start);
      nextCaret = start - 1;
    }

    writeReactInputValue(el, nextVal, nextCaret);
    syncMetaFromInput(el);
  }, [ensureActiveInput, syncMetaFromInput]);

  const handleClearInput = useCallback(() => {
    const el = ensureActiveInput();
    if (!el) return;
    writeReactInputValue(el, '', 0);
    syncMetaFromInput(el);
  }, [ensureActiveInput, syncMetaFromInput]);

  const handleHideKeyboard = useCallback(() => {
    if (activeInputRef.current) {
      activeInputRef.current.blur();
    }
    setFocusedEl(null);
    if (keyboardPref === 'always') {
      setKeyboardPref('auto');
    }
  }, [keyboardPref]);

  const handleEnterOrDone = useCallback(() => {
    const el = activeInputRef.current;
    if (!el) {
      handleHideKeyboard();
      return;
    }

    if (el instanceof HTMLTextAreaElement) {
      handleInsertText('\n');
      return;
    }

    el.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true })
    );
    el.dispatchEvent(
      new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', bubbles: true })
    );

    const hint = (el.enterKeyHint || '').toLowerCase();
    if (hint === 'next') {
      const scope = phoneBodyRef.current ?? document;
      const editables = Array.from(scope.querySelectorAll('input, textarea')).filter(
        (node): node is EditableElement => isEditableElement(node)
      );
      const idx = editables.indexOf(el);
      if (idx >= 0 && idx + 1 < editables.length) {
        editables[idx + 1].focus();
        return;
      }
    }

    el.blur();
    setFocusedEl(null);
  }, [handleHideKeyboard, handleInsertText]);

  const handleShiftPress = useCallback(() => {
    setShiftMode((prev) => {
      if (prev === 'off') return 'once';
      if (prev === 'once') return 'caps';
      return 'off';
    });
  }, []);

  const handleManualKeyboardToggle = useCallback(() => {
    const currentlyVisible =
      keyboardPref === 'always' || (keyboardPref === 'auto' && focusedEl !== null);

    if (currentlyVisible) {
      handleHideKeyboard();
      return;
    }

    setKeyboardPref('always');
    ensureActiveInput();
  }, [ensureActiveInput, focusedEl, handleHideKeyboard, keyboardPref]);

  const isKeyboardVisible =
    showPhoneFrame &&
    keyboardPref !== 'hidden' &&
    (keyboardPref === 'always' || focusedEl !== null);

  const renderKeyButton = (
    id: string,
    label: ReactNode,
    onAction: () => void,
    variant: 'char' | 'special' | 'primary' | 'space' | 'chip' = 'char',
    extraStyle?: CSSProperties
  ) => {
    const isPressed = pressedKey === id;
    const baseStyle: CSSProperties =
      variant === 'primary'
        ? primaryKeyStyle
        : variant === 'special'
          ? specialKeyStyle
          : variant === 'space'
            ? spaceKeyStyle
            : variant === 'chip'
              ? quickChipStyle
              : charKeyStyle;

    return (
      <button
        key={id}
        type="button"
        aria-label={typeof label === 'string' ? label : id}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          e.preventDefault();
          flashKey(id);
          onAction();
        }}
        style={{
          ...baseStyle,
          ...extraStyle,
          transform: isPressed ? 'scale(0.95)' : 'scale(1)',
          filter: isPressed ? 'brightness(0.9)' : 'none',
        }}
      >
        {label}
      </button>
    );
  };

  const keyboardElement = isKeyboardVisible ? (
    <div
      ref={keyboardRef}
      onMouseDown={(e) => e.preventDefault()}
      style={isPortalInput ? portalKeyboardContainerStyle : dockedKeyboardContainerStyle}
    >
      {/* Top keyboard toolbar + preview / email suggestion chips */}
      <div style={keyboardTopStripStyle}>
        <div style={keyboardChipsScrollStyle}>
          {inputMeta.isEmail ? (
            EMAIL_QUICK_CHIPS.map((chip) =>
              renderKeyButton(`chip-${chip}`, chip, () => handleInsertText(chip), 'chip')
            )
          ) : (
            <div style={activeFieldPreviewStyle}>
              <span style={{ color: '#64748b', fontWeight: 600, marginRight: 6 }}>
                {inputMeta.label}:
              </span>
              <span style={{ color: '#0f172a', fontWeight: 500 }}>
                {inputMeta.preview || 'Mulai ketik...'}
              </span>
            </div>
          )}
        </div>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleHideKeyboard}
          style={hideKeyboardBtnStyle}
          title="Tutup Keyboard HP"
        >
          ⌨ ⌄
        </button>
      </div>

      {/* Keypad Layouts */}
      {keyboardPage === 'numpad' ? (
        <div style={numpadGridStyle}>
          {NUMPAD_ROWS.map((row, rowIdx) => (
            <div key={`num-row-${rowIdx}`} style={numpadRowStyle}>
              {row.map((token) => {
                if (token === 'BACKSPACE') {
                  return renderKeyButton(
                    'num-bksp',
                    '⌫',
                    handleBackspace,
                    'special',
                    numpadSpecialCellStyle
                  );
                }
                if (token === 'CLEAR') {
                  return renderKeyButton(
                    'num-clear',
                    'C',
                    handleClearInput,
                    'special',
                    numpadSpecialCellStyle
                  );
                }
                if (token === 'ABC') {
                  return renderKeyButton(
                    'num-abc',
                    'ABC',
                    () => setKeyboardPage('alpha'),
                    'special',
                    numpadSpecialCellStyle
                  );
                }
                if (token === 'DONE') {
                  return renderKeyButton(
                    'num-done',
                    'Selesai',
                    handleEnterOrDone,
                    'primary',
                    numpadPrimaryCellStyle
                  );
                }
                return renderKeyButton(
                  `num-${token}`,
                  token,
                  () => handleInsertText(token),
                  'char',
                  numpadDigitCellStyle
                );
              })}
            </div>
          ))}
        </div>
      ) : (
        <div style={qwertyBodyStyle}>
          {(keyboardPage === 'alpha' ? ALPHA_ROWS : SYMBOL_ROWS).map((row, rowIndex) => {
            const isThirdRow = rowIndex === 2;
            const isSecondAlphaRow = keyboardPage === 'alpha' && rowIndex === 1;

            return (
              <div
                key={`${keyboardPage}-row-${rowIndex}`}
                style={{
                  ...qwertyRowStyle,
                  paddingLeft: isSecondAlphaRow ? 14 : 0,
                  paddingRight: isSecondAlphaRow ? 14 : 0,
                }}
              >
                {isThirdRow &&
                  (keyboardPage === 'alpha'
                    ? renderKeyButton(
                        'key-shift',
                        shiftMode === 'caps' ? '⇪' : '⇧',
                        handleShiftPress,
                        shiftMode !== 'off' ? 'primary' : 'special',
                        { flex: 1.35, fontSize: 16 }
                      )
                    : renderKeyButton(
                        'key-dot-sym',
                        '•',
                        () => handleInsertText('•'),
                        'special',
                        { flex: 1.25 }
                      ))}

                {row.map((keyChar) => {
                  const displayChar =
                    keyboardPage === 'alpha' && shiftMode !== 'off'
                      ? keyChar.toUpperCase()
                      : keyChar;
                  return renderKeyButton(
                    `key-${keyboardPage}-${keyChar}`,
                    displayChar,
                    () => handleInsertText(keyChar),
                    'char',
                    { flex: 1 }
                  );
                })}

                {isThirdRow &&
                  renderKeyButton('key-bksp', '⌫', handleBackspace, 'special', {
                    flex: 1.4,
                    fontSize: 15,
                  })}
              </div>
            );
          })}

          {/* Bottom Space / Mode / Done row */}
          <div style={qwertyRowStyle}>
            {renderKeyButton(
              'key-mode',
              keyboardPage === 'alpha' ? '123' : 'ABC',
              () => setKeyboardPage((prev) => (prev === 'alpha' ? 'symbols' : 'alpha')),
              'special',
              { flex: 1.35, fontSize: 12, fontWeight: 700 }
            )}

            {renderKeyButton(
              'key-left-punct',
              inputMeta.isEmail ? '@' : ',',
              () => handleInsertText(inputMeta.isEmail ? '@' : ','),
              'special',
              { flex: 0.9, fontSize: 16 }
            )}

            {renderKeyButton(
              'key-space',
              'Spasi',
              () => handleInsertText(' '),
              'space',
              { flex: 3.4, fontSize: 12 }
            )}

            {renderKeyButton('key-dot', '.', () => handleInsertText('.'), 'special', {
              flex: 0.9,
              fontSize: 18,
            })}

            {renderKeyButton(
              'key-enter',
              inputMeta.isMultiline ? '↵' : 'Selesai',
              handleEnterOrDone,
              'primary',
              { flex: 1.65, fontSize: inputMeta.isMultiline ? 16 : 12, fontWeight: 700 }
            )}
          </div>
        </div>
      )}
    </div>
  ) : null;

  return (
    <div style={showPhoneFrame ? deskStageStyle : fullscreenStageStyle}>
      {/* Compact Top Desk Controls */}
      {showPhoneFrame ? (
        <div style={topToolbarStyle}>
          <div style={toolbarBadgeStyle}>
            <span style={{ fontSize: 13 }}>📱</span>
            <span>Simulasi HP Interaktif</span>
          </div>

          <div style={toolbarButtonsGroupStyle}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleManualKeyboardToggle}
              style={{
                ...toolbarActionBtnStyle,
                backgroundColor: isKeyboardVisible ? '#2563eb' : 'rgba(255,255,255,0.12)',
                color: '#ffffff',
              }}
            >
              {isKeyboardVisible ? '⌨ Tutup Keyboard HP' : '⌨ Buka Keyboard HP'}
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setKeyboardPref((prev) => (prev === 'hidden' ? 'auto' : 'hidden'))}
              style={{
                ...toolbarActionBtnStyle,
                backgroundColor:
                  keyboardPref === 'hidden' ? '#f59e0b' : 'rgba(255,255,255,0.08)',
                color: keyboardPref === 'hidden' ? '#0f172a' : '#e2e8f0',
              }}
              title="Aktifkan/matikan pop-up keyboard HP otomatis saat klik kolom input"
            >
              {keyboardPref === 'hidden' ? 'Auto Keyboard: Mati' : 'Auto Keyboard: Aktif'}
            </button>

            <button
              type="button"
              onClick={() => setShellModeEnabled(false)}
              style={toolbarActionBtnStyle}
              title="Perluas tampilan ke Layar Penuh PC"
            >
              ⛶ Layar Penuh
            </button>
          </div>
        </div>
      ) : null}

      {/* Smartphone Hardware Frame (stays structurally constant so children never remount) */}
      <div style={showPhoneFrame ? phoneBezelStyle : fullscreenFrameStyle}>
        {showPhoneFrame ? (
          <div style={phoneStatusBarStyle}>
            <span style={statusTimeStyle}>{clockText}</span>

            <div style={phoneNotchPillStyle}>
              <div style={phoneSpeakerSlotStyle} />
              <div style={phoneCameraDotStyle} />
            </div>

            <div style={statusIconsGroupStyle}>
              <span style={{ fontSize: 10, fontWeight: 700, color: '#0f172a' }}>5G</span>
              <svg width="14" height="11" viewBox="0 0 14 11" aria-hidden="true">
                <rect x="0" y="7" width="2.4" height="4" rx="0.6" fill="#0f172a" />
                <rect x="3.5" y="5" width="2.4" height="6" rx="0.6" fill="#0f172a" />
                <rect x="7" y="3" width="2.4" height="8" rx="0.6" fill="#0f172a" />
                <rect x="10.5" y="1" width="2.4" height="10" rx="0.6" fill="#0f172a" />
              </svg>
              <svg width="20" height="11" viewBox="0 0 20 11" aria-hidden="true">
                <rect
                  x="0.7"
                  y="1.2"
                  width="16"
                  height="8.6"
                  rx="2.2"
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="1.2"
                />
                <rect x="2.2" y="2.7" width="11.5" height="5.6" rx="1" fill="#16a34a" />
                <rect x="17.5" y="3.8" width="1.6" height="3.4" rx="0.7" fill="#0f172a" />
              </svg>
            </div>
          </div>
        ) : null}

        {/* App Viewport (shrinks cleanly like Android adjustResize when keyboard opens) */}
        <div
          ref={phoneBodyRef}
          style={showPhoneFrame ? phoneAppViewportStyle : fullscreenViewportStyle}
        >
          {children}
        </div>

        {/* Docked Keyboard inside Phone Screen */}
        {showPhoneFrame && !isPortalInput ? keyboardElement : null}

        {/* Bottom Phone Gesture Navigation Bar */}
        {showPhoneFrame ? (
          <div style={phoneHomeIndicatorBarStyle}>
            <div style={phoneHomeIndicatorPillStyle} />
          </div>
        ) : null}
      </div>

      {/* Floating Keyboard if a full-screen Modal portal input is focused */}
      {showPhoneFrame && isPortalInput ? keyboardElement : null}

      {/* Floating Restore Button while in PC Fullscreen Mode */}
      {!showPhoneFrame && isPhoneViewportEligible ? (
        <button
          type="button"
          onClick={() => setShellModeEnabled(true)}
          style={floatingRestoreBtnStyle}
          title="Kembali ke Tampilan HP & Keyboard Virtual"
        >
          <span>📱 Mode HP</span>
        </button>
      ) : null}
    </div>
  );
}

export function MobilePhoneShell({ children }: MobilePhoneShellProps) {
  if (Platform.OS !== 'web') {
    return <>{children}</>;
  }
  return <WebPhoneShellImpl>{children}</WebPhoneShellImpl>;
}

const deskStageStyle: CSSProperties = {
  width: '100vw',
  height: '100dvh',
  background: 'radial-gradient(circle at top, #1e293b 0%, #0f172a 55%, #020617 100%)',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '8px 12px 12px',
  boxSizing: 'border-box',
  overflow: 'hidden',
  gap: 8,
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
};

const topToolbarStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  flexWrap: 'wrap',
  gap: 8,
  width: 'min(420px, calc(100vw - 24px))',
};

const toolbarBadgeStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  color: '#e2e8f0',
  fontSize: 12,
  fontWeight: 600,
  letterSpacing: 0.2,
};

const toolbarButtonsGroupStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  flexWrap: 'wrap',
};

const toolbarActionBtnStyle: CSSProperties = {
  border: '1px solid rgba(255,255,255,0.16)',
  backgroundColor: 'rgba(255,255,255,0.1)',
  color: '#f8fafc',
  borderRadius: 999,
  padding: '5px 10px',
  fontSize: 11,
  fontWeight: 600,
  cursor: 'pointer',
  lineHeight: 1.2,
  transition: 'background-color 0.15s ease',
};

const phoneBezelStyle: CSSProperties = {
  width: 'min(410px, calc(100vw - 24px))',
  height: 'min(840px, calc(100dvh - 58px))',
  borderRadius: 42,
  border: '9px solid #111827',
  outline: '2px solid rgba(148, 163, 184, 0.28)',
  boxShadow: '0 24px 60px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255,255,255,0.08)',
  backgroundColor: '#f8fafc',
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
  position: 'relative',
  boxSizing: 'border-box',
};

const phoneStatusBarStyle: CSSProperties = {
  height: 30,
  flexShrink: 0,
  padding: '0 18px',
  backgroundColor: '#ffffff',
  borderBottom: '1px solid #f1f5f9',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  userSelect: 'none',
};

const statusTimeStyle: CSSProperties = {
  fontSize: 12,
  fontWeight: 700,
  color: '#0f172a',
  minWidth: 42,
};

const phoneNotchPillStyle: CSSProperties = {
  width: 96,
  height: 18,
  borderRadius: 999,
  backgroundColor: '#0f172a',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 8,
};

const phoneSpeakerSlotStyle: CSSProperties = {
  width: 34,
  height: 4,
  borderRadius: 99,
  backgroundColor: '#334155',
};

const phoneCameraDotStyle: CSSProperties = {
  width: 7,
  height: 7,
  borderRadius: '50%',
  backgroundColor: '#1e3a8a',
  border: '1px solid #475569',
};

const statusIconsGroupStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 5,
  minWidth: 56,
  justifyContent: 'flex-end',
};

const phoneAppViewportStyle: CSSProperties = {
  flex: 1,
  minHeight: 0,
  width: '100%',
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
  position: 'relative',
  backgroundColor: '#f8fafc',
};

const dockedKeyboardContainerStyle: CSSProperties = {
  flexShrink: 0,
  width: '100%',
  backgroundColor: '#e2e8f0',
  borderTop: '1px solid #cbd5e1',
  padding: '4px 5px 7px',
  boxSizing: 'border-box',
  userSelect: 'none',
  zIndex: 40,
};

const portalKeyboardContainerStyle: CSSProperties = {
  position: 'fixed',
  left: '50%',
  bottom: 12,
  transform: 'translateX(-50%)',
  width: 'min(392px, calc(100vw - 24px))',
  backgroundColor: '#e2e8f0',
  border: '1px solid #94a3b8',
  borderRadius: 18,
  padding: '6px 6px 10px',
  boxShadow: '0 18px 42px rgba(15, 23, 42, 0.45)',
  boxSizing: 'border-box',
  userSelect: 'none',
  zIndex: 100000,
};

const keyboardTopStripStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 6,
  paddingBottom: 5,
};

const keyboardChipsScrollStyle: CSSProperties = {
  flex: 1,
  display: 'flex',
  alignItems: 'center',
  gap: 5,
  overflowX: 'auto',
  scrollbarWidth: 'none',
};

const activeFieldPreviewStyle: CSSProperties = {
  fontSize: 11,
  backgroundColor: 'rgba(255,255,255,0.72)',
  borderRadius: 8,
  padding: '4px 8px',
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  maxWidth: '100%',
};

const hideKeyboardBtnStyle: CSSProperties = {
  border: 'none',
  backgroundColor: '#cbd5e1',
  color: '#1e293b',
  borderRadius: 8,
  padding: '4px 9px',
  fontSize: 12,
  fontWeight: 700,
  cursor: 'pointer',
  flexShrink: 0,
};

const qwertyBodyStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 5,
};

const qwertyRowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 4,
};

const baseKeyStyle: CSSProperties = {
  height: 39,
  border: 'none',
  borderRadius: 7,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: 16,
  fontWeight: 500,
  cursor: 'pointer',
  padding: 0,
  transition: 'transform 0.06s ease, filter 0.06s ease',
  boxShadow: '0 1px 0 rgba(15, 23, 42, 0.25)',
  userSelect: 'none',
  touchAction: 'manipulation',
};

const charKeyStyle: CSSProperties = {
  ...baseKeyStyle,
  backgroundColor: '#ffffff',
  color: '#0f172a',
};

const specialKeyStyle: CSSProperties = {
  ...baseKeyStyle,
  backgroundColor: '#cbd5e1',
  color: '#0f172a',
  fontSize: 13,
  fontWeight: 600,
};

const spaceKeyStyle: CSSProperties = {
  ...baseKeyStyle,
  backgroundColor: '#ffffff',
  color: '#475569',
  fontWeight: 500,
};

const primaryKeyStyle: CSSProperties = {
  ...baseKeyStyle,
  backgroundColor: '#2563eb',
  color: '#ffffff',
  fontWeight: 700,
};

const quickChipStyle: CSSProperties = {
  border: '1px solid #cbd5e1',
  backgroundColor: '#ffffff',
  color: '#1d4ed8',
  borderRadius: 999,
  padding: '4px 9px',
  fontSize: 11,
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  flexShrink: 0,
};

const numpadGridStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 5,
};

const numpadRowStyle: CSSProperties = {
  display: 'flex',
  gap: 5,
};

const numpadDigitCellStyle: CSSProperties = {
  flex: 1,
  height: 41,
  fontSize: 18,
  fontWeight: 600,
};

const numpadSpecialCellStyle: CSSProperties = {
  flex: 1,
  height: 41,
  fontSize: 14,
  fontWeight: 700,
};

const numpadPrimaryCellStyle: CSSProperties = {
  flex: 1,
  height: 41,
  fontSize: 13,
  fontWeight: 700,
};

const phoneHomeIndicatorBarStyle: CSSProperties = {
  height: 16,
  flexShrink: 0,
  backgroundColor: '#f8fafc',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
};

const phoneHomeIndicatorPillStyle: CSSProperties = {
  width: 116,
  height: 4,
  borderRadius: 99,
  backgroundColor: '#94a3b8',
};

const floatingRestoreBtnStyle: CSSProperties = {
  position: 'fixed',
  right: 16,
  bottom: 16,
  zIndex: 99999,
  border: 'none',
  borderRadius: 999,
  padding: '9px 14px',
  backgroundColor: '#0f172a',
  color: '#ffffff',
  fontSize: 12,
  fontWeight: 700,
  boxShadow: '0 8px 24px rgba(15, 23, 42, 0.35)',
  cursor: 'pointer',
};

const fullscreenStageStyle: CSSProperties = {
  width: '100vw',
  height: '100dvh',
  backgroundColor: '#f8fafc',
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
};

const fullscreenFrameStyle: CSSProperties = {
  flex: 1,
  minHeight: 0,
  width: '100%',
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
};

const fullscreenViewportStyle: CSSProperties = {
  flex: 1,
  minHeight: 0,
  width: '100%',
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
  position: 'relative',
};
