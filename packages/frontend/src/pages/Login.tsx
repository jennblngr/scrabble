import { useState } from "react";
import { login } from "../api/auth";
import { ThemeToggle } from "../components/ThemeToggle";
import { PasswordField } from "../components/PasswordField";

interface LoginProps {
  onLoggedIn: (username: string) => void;
}

export function Login({ onLoggedIn }: LoginProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const me = await login(username, password);
      onLoggedIn(me.username);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login">
      <div className="login__header">
        <h1>Scrabble</h1>
        <ThemeToggle />
      </div>
      <form onSubmit={handleSubmit}>
        <label>
          Pseudo
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
          />
        </label>
        <PasswordField label="Mot de passe" value={password} onChange={setPassword} autoComplete="current-password" />
        {error && <p className="login__error">{error}</p>}
        <button type="submit" disabled={loading}>
          {loading ? "Connexion..." : "Se connecter"}
        </button>
      </form>
      <a className="login__demo-link" href="#/demo">
        Essayer la démo
      </a>
    </div>
  );
}
