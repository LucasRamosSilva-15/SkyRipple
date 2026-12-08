import { useState, useEffect } from 'react';
import { Keyboard } from '@capacitor/keyboard';

export const useKeyboard = () => {
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const handles = [];
    let active = true;

    const setupNativeKeyboard = async () => {
      try {
        const willShow = await Keyboard.addListener('keyboardWillShow', () => {
          if (active) setIsKeyboardVisible(true);
        });
        const didShow = await Keyboard.addListener('keyboardDidShow', () => {
          if (active) setIsKeyboardVisible(true);
        });
        const willHide = await Keyboard.addListener('keyboardWillHide', () => {
          if (active) {
            setIsKeyboardVisible(false);
            setKeyboardHeight(0);
          }
        });
        const didHide = await Keyboard.addListener('keyboardDidHide', () => {
          if (active) {
            setIsKeyboardVisible(false);
            setKeyboardHeight(0);
          }
        });
        handles.push(willShow, didShow, willHide, didHide);
      } catch {}
    };

    setupNativeKeyboard();

    const handleViewportChange = () => {
      if (!window.visualViewport) return;
      const diff = window.innerHeight - window.visualViewport.height;
      if (diff > 150) {
        setIsKeyboardVisible(true);
        setKeyboardHeight(diff);
      } else {
        setKeyboardHeight(0);
      }
    };

    if (typeof window !== 'undefined' && window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleViewportChange);
    }

    return () => {
      active = false;
      handles.forEach((h) => h?.remove?.().catch?.(() => {}));
      if (typeof window !== 'undefined' && window.visualViewport) {
        window.visualViewport.removeEventListener('resize', handleViewportChange);
      }
    };
  }, []);

  return { isKeyboardVisible, keyboardHeight };
};
