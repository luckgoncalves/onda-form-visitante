'use client';
import { useState } from "react";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import ButtonForm from "@/components/button-form";
import { redefinirSenha } from "../esqueci-senha/actions";

export default function RedefinirSenhaForm({ token }: { token: string }) {
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [concluido, setConcluido] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (senha.length < 6) {
      setError('A senha deve ter pelo menos 6 caracteres');
      return;
    }
    if (senha !== confirmacao) {
      setError('As senhas não coincidem');
      return;
    }

    setIsLoading(true);
    try {
      const result = await redefinirSenha(token, senha);
      if (result.ok) {
        setConcluido(true);
      } else {
        setError(result.erro);
      }
    } catch {
      setError('Ocorreu um erro ao alterar a senha. Tente novamente.');
    } finally {
      setIsLoading(false);
    }
  };

  if (concluido) {
    return (
      <div className="flex flex-col gap-4">
        <Alert className="border-blue-200 bg-blue-50 text-blue-900">
          <AlertDescription>Senha alterada! Agora é só entrar com a nova senha.</AlertDescription>
        </Alert>
        <Link
          href="/login"
          className="inline-flex h-10 items-center justify-center rounded-md bg-onda-darkBlue px-4 text-sm font-medium text-white hover:bg-onda-darkBlue/90"
        >
          Ir para o login
        </Link>
      </div>
    );
  }

  return (
    <form className="flex flex-col mx-auto gap-4" onSubmit={handleSubmit}>
      <Label htmlFor="senha">Nova senha:</Label>
      <Input
        id="senha"
        type="password"
        autoComplete="new-password"
        value={senha}
        onChange={(e) => setSenha(e.target.value)}
        required
      />

      <Label htmlFor="confirmacao">Confirmar nova senha:</Label>
      <Input
        id="confirmacao"
        type="password"
        autoComplete="new-password"
        value={confirmacao}
        onChange={(e) => setConfirmacao(e.target.value)}
        required
      />

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <ButtonForm
        className="w-full mx-auto"
        type="submit"
        label={isLoading ? 'Salvando...' : 'Salvar nova senha'}
        disabled={isLoading}
      />
    </form>
  );
}
