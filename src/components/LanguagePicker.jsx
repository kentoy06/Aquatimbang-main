import React, { useContext } from "react";
import { LANGUAGES, LanguageSetterContext } from "../i18n/vendor.js";
import Icon from "./Icon.jsx";

/** Language dropdown for the landing, login and register pages. */
export default function LanguagePicker({ className = "" }) {
  const setting = useContext(LanguageSetterContext);
  if (!setting) return null;
  return (
    <label className={`lang-picker ${className}`}>
      <Icon name="globe" size={15} />
      <select value={setting.language} onChange={(e) => setting.setLanguage(e.target.value)} aria-label="Language">
        {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
      </select>
    </label>
  );
}
