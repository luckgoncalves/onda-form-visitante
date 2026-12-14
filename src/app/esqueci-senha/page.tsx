'use client';
import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import ButtonForm from "@/components/button-form";
import { solicitarRedefinicaoSenha } from "./actions";

export default function EsqueciSenhaPage() {
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviado, setEnviado] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    try {
      const result = await solicitarRedefinicaoSenha(email);
      if (result.ok) {
        setEnviado(true);
      } else {
        setError(result.erro);
      }
    } catch {
      setError('Ocorreu um erro. Tente novamente.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="flex w-full h-[100%] justify-center min-h-screen flex-col items-center gap-4 p-4 bg-onda-darkBlue">
      <div className="w-full max-w-md">
        <Link href="/login">
          <Button variant="ghost" className="text-white hover:bg-white/10 mb-4">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Voltar
          </Button>
        </Link>
      </div>

      <Image
        src="/logos/logo-principal-branco.png"
        alt="Igreja Onda"
        width={240}
        height={50}
        className="h-12 w-auto"
        priority
      />

      <Card className="p-4 w-full max-w-md bg-white border-none">
        <CardContent className="p-6 sm:p-10">
          <div className="mb-6">
            <h2 className="text-xl font-semibold text-gray-900">Esqueci minha senha</h2>
            <p className="text-sm text-gray-600 mt-1">
              Informe o e-mail da sua conta e enviaremos um link para criar uma nova senha.
            </p>
          </div>

          {enviado ? (
            <div className="flex flex-col gap-4">
              <Alert className="border-blue-200 bg-blue-50 text-blue-900">
                <AlertDescription>
                  Se existir uma conta com o e-mail <strong>{email.trim()}</strong>, você vai receber o link em alguns minutos. Confira também a caixa de spam.
                </AlertDescription>
              </Alert>
              <Link href="/login" className="text-center text-sm text-primary hover:underline font-medium">
                Voltar para o login
              </Link>
            </div>
          ) : (
            <form className="flex flex-col mx-auto gap-4" onSubmit={handleSubmit}>
              <Label htmlFor="email">E-mail:</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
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
                label={isLoading ? 'Enviando...' : 'Enviar link'}
                disabled={isLoading}
              />
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
