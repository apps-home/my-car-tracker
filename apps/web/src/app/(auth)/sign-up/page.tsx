'use client'

import { Button } from '@lib/ui/components/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle
} from '@lib/ui/components/card'
import { Checkbox } from '@lib/ui/components/checkbox'
import { Input } from '@lib/ui/components/input'
import { Label } from '@lib/ui/components/label'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { toast } from 'sonner'

import { AppLogo } from '@/shared/components/AppLogo'
import {
  Captcha,
  type CaptchaHandle,
  captchaHeaders,
  isCaptchaEnabled
} from '@/shared/components/Captcha'
import { signUp } from '@/shared/lib/auth-client'

export default function SignUpPage() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [acceptTerms, setAcceptTerms] = useState(false)
  const [isPending, setIsPending] = useState(false)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const captchaRef = useRef<CaptchaHandle>(null)

  const isCaptchaPending = isCaptchaEnabled && !captchaToken

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!name || !email || !password || !confirmPassword) {
      toast.error('Preencha todos os campos')
      return
    }

    if (password !== confirmPassword) {
      toast.error('As senhas não coincidem')
      return
    }

    if (password.length < 8) {
      toast.error('A senha deve ter pelo menos 8 caracteres')
      return
    }

    if (!acceptTerms) {
      toast.error('Você deve aceitar os termos de uso')
      return
    }

    setIsPending(true)

    const { data, error } = await signUp.email({
      name,
      email,
      password,
      fetchOptions: { headers: captchaHeaders(captchaToken) }
    })

    setIsPending(false)

    if (error) {
      captchaRef.current?.reset()
      toast.error(error.message || 'Erro ao criar conta')
      return
    }

    if (data) {
      toast.success('Conta criada com sucesso!')
      router.push('/sign-in')
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-4 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-xl bg-primary/10">
            <AppLogo className="size-6 text-primary" />
          </div>
          <div>
            <CardTitle className="text-xl">Criar conta</CardTitle>
            <CardDescription className="mt-1">
              Preencha os dados abaixo para criar sua conta
            </CardDescription>
          </div>
        </CardHeader>

        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="name">Nome completo</Label>
              <Input
                id="name"
                type="text"
                placeholder="Seu nome"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={isPending}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">E-mail</Label>
              <Input
                id="email"
                type="email"
                placeholder="seu@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={isPending}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Senha</Label>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isPending}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirmar senha</Label>
              <Input
                id="confirmPassword"
                type="password"
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={isPending}
              />
            </div>

            <div className="flex items-center gap-2">
              <Checkbox
                id="terms"
                checked={acceptTerms}
                onCheckedChange={(checked) => setAcceptTerms(checked === true)}
                disabled={isPending}
              />
              <Label htmlFor="terms" className="cursor-pointer">
                Aceito os termos de uso e política de privacidade
              </Label>
            </div>

            <Captcha ref={captchaRef} onChange={setCaptchaToken} />
          </CardContent>

          <CardFooter className="flex flex-col gap-4">
            <Button
              type="submit"
              className="w-full"
              disabled={isPending || isCaptchaPending}
            >
              {isPending ? 'Criando conta...' : 'Criar conta'}
            </Button>

            <p className="text-center text-muted-foreground text-xs">
              Já tem uma conta?{' '}
              <a href="/sign-in" className="text-primary hover:underline">
                Fazer login
              </a>
            </p>
          </CardFooter>
        </form>
      </Card>
    </div>
  )
}
