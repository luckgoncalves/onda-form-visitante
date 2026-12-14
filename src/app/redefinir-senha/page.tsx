import Image from "next/image";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { validarTokenRedefinicao } from "../esqueci-senha/actions";
import RedefinirSenhaForm from "./redefinir-senha-form";

export const dynamic = 'force-dynamic';

export default async function RedefinirSenhaPage({ searchParams }: { searchParams: { token?: string } }) {
  const token = searchParams.token || '';
  const tokenValido = await validarTokenRedefinicao(token);

  return (
    <main className="flex w-full h-[100%] justify-center min-h-screen flex-col items-center gap-4 p-4 bg-onda-darkBlue">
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
            <h2 className="text-xl font-semibold text-gray-900">Criar nova senha</h2>
          </div>

          {tokenValido ? (
            <RedefinirSenhaForm token={token} />
          ) : (
            <div className="flex flex-col gap-4">
              <Alert variant="destructive">
                <AlertDescription>Este link expirou ou já foi usado.</AlertDescription>
              </Alert>
              <Link href="/esqueci-senha" className="text-center text-sm text-primary hover:underline font-medium">
                Pedir um novo link
              </Link>
            </div>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
