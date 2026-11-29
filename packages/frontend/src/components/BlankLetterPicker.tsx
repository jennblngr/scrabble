import { useEffect } from "react";
import { BLANK, LETTER_DATA } from "@scrabble/shared";

const LETTERS = LETTER_DATA.map((l) => l.letter).filter((letter) => letter !== BLANK);

interface BlankLetterPickerProps {
  onPick: (letter: string) => void;
  onCancel: () => void;
}

/** Full-screen choice of the letter a blank tile stands for. */
export function BlankLetterPicker({ onPick, onCancel }: BlankLetterPickerProps) {
  // A physical keyboard can type the letter directly, or close with Escape.
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Escape") {
        onCancel();
        return;
      }
      const letter = e.key.toUpperCase();
      if (LETTERS.includes(letter)) onPick(letter);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onPick, onCancel]);

  return (
    <div className="blank-picker" role="dialog" aria-modal="true" aria-labelledby="blank-picker-title">
      <div className="blank-picker__content">
        <h2 id="blank-picker-title" className="blank-picker__title">
          Joker
        </h2>
        <p className="blank-picker__hint">Quelle lettre veux-tu jouer ?</p>
        <div className="blank-picker__letters">
          {LETTERS.map((letter) => (
            <button
              key={letter}
              type="button"
              className="tile blank-picker__letter"
              aria-label={`Lettre ${letter}`}
              onClick={() => onPick(letter)}
            >
              {letter}
            </button>
          ))}
        </div>
        <button type="button" className="blank-picker__cancel" onClick={onCancel}>
          Annuler
        </button>
      </div>
    </div>
  );
}
