import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '../../../services/api';
import { PanelProvider } from '../PanelContext';
import { translate } from '../i18n';
import { buildContact, normalizeWhatsapp, validateContact } from '../rules';

vi.mock('../../../services/api', () => ({ api: { get: vi.fn(), put: vi.fn(), post: vi.fn() } }));
const idioma = vi.hoisted(() => ({ lang: 'pt' }));
vi.mock('../LangContext', () => ({ useLang: () => ({ lang: idioma.lang, t: (k, p) => translate(idioma.lang, k, p), err: (e) => e?.response?.data?.error ?? 'erro' }) }));
import Marketing from './Marketing';

/** adicionar-fale-conosco-e-whatsapp-na-loja-dropshipping: contato da loja na seção Marketing e SEO do painel da loja. */
const notify = vi.fn(); const reload = vi.fn(async () => undefined);
const abrir = (rascunho = {}, access = 'edit') => render(
  <PanelProvider value={{ store: { id: 9 }, config: { rascunho }, access, reload, notify }}><Marketing /></PanelProvider>,
);
const campo = (k) => screen.getByTestId(`field-${k}`);
beforeEach(() => { vi.clearAllMocks(); idioma.lang = 'pt'; api.put.mockResolvedValue({ data: {} }); });
afterEach(cleanup);

describe('regras do contato (mesmas do servidor)', () => {
  it.each([['(92) 99999-0000', '5592999990000'], ['92 3333-4444', '559233334444'], ['+55 92 99999-0000', '5592999990000'], ['+44 7911 123456', '447911123456']])('%s -> %s', (e, s) => {
    expect(normalizeWhatsapp(e)).toBe(s);
  });
  it.each(['123', 'abc', '(92) 99999-00a0', '1234567890123456', 'wa.me/5592999990000', null])('recusa %p', (v) => { expect(normalizeWhatsapp(v)).toBeNull(); });
  it('validação por campo; em branco é válido', () => {
    expect(validateContact({})).toEqual({});
    expect(validateContact({ email: 'a@loja.com.br', whatsapp: '92999990000' })).toEqual({});
    expect(validateContact({ email: 'sem-arroba', whatsapp: '123' })).toEqual({ email: 'err_contact_email', whatsapp: 'err_contact_whatsapp' });
    expect(validateContact({ email: `${'a'.repeat(160)}@x.com` })).toEqual({ email: 'err_contact_email' });
  });
  it('corpo: tira espaços e manda vazio para remover', () => {
    expect(buildContact({ email: ' a@loja.com.br ', whatsapp: '' })).toEqual({ email: 'a@loja.com.br', whatsapp: '' });
    expect(buildContact(undefined)).toEqual({ email: '', whatsapp: '' });
  });
});

describe('contato na seção Marketing e SEO', () => {
  it('mostra o aviso de dado público, carrega o rascunho e o link de teste do WhatsApp', async () => {
    abrir({ contato: { email: 'a@loja.com.br', whatsapp: '5592999990000' } });
    expect(screen.getByTestId('contact-note')).toHaveTextContent(/visíveis a qualquer visitante/);
    await waitFor(() => expect(campo('email')).toHaveValue('a@loja.com.br'));
    expect(campo('whatsapp')).toHaveValue('5592999990000');
    const link = screen.getByRole('link', { name: 'Testar o link do WhatsApp' });
    expect(link).toHaveAttribute('href', 'https://wa.me/5592999990000');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
  });

  it('e-mail sem @ mostra o erro e desabilita o salvar, sem chamar a API', async () => {
    const u = userEvent.setup(); abrir({ contato: { email: 'a@loja.com.br' } });
    await waitFor(() => expect(campo('email')).toHaveValue('a@loja.com.br'));
    await u.clear(campo('email')); await u.type(campo('email'), 'contatoloja.com.br');
    expect(screen.getByText('E-mail inválido.')).toBeInTheDocument();
    expect(screen.getByTestId('save-marketing')).toBeDisabled();
    expect(api.put).not.toHaveBeenCalled();
  });

  it('WhatsApp inválido: erro, sem link de teste e salvar desabilitado', async () => {
    const u = userEvent.setup(); abrir({ contato: { whatsapp: '5592999990000' } });
    await waitFor(() => expect(campo('whatsapp')).toHaveValue('5592999990000'));
    await u.clear(campo('whatsapp')); await u.type(campo('whatsapp'), '123');
    expect(screen.getByText(/WhatsApp inválido: informe DDD e número/)).toBeInTheDocument();
    expect(screen.queryByTestId('contact-test')).toBeNull();
    expect(screen.getByTestId('save-marketing')).toBeDisabled();
  });

  it('salva o contato junto do rascunho de rastreio e SEO, sem perder o SEO por produto', async () => {
    const u = userEvent.setup(); abrir({ seo: { titulo: 'Loja', produtos: { 3: { titulo: 'Cuba' } } }, tracking: { gtm: 'GTM-AB12' } });
    await waitFor(() => expect(campo('titulo')).toHaveValue('Loja'));
    await u.type(campo('email'), 'a@loja.com.br'); await u.type(campo('whatsapp'), '(92) 99999-0000');
    await u.click(screen.getByTestId('save-marketing'));
    await waitFor(() => expect(api.put).toHaveBeenCalled());
    const [url, body] = api.put.mock.calls[0];
    expect(url).toBe('/api/v1/dropshipping/stores/9/storefront/draft');
    expect(body.contato).toEqual({ email: 'a@loja.com.br', whatsapp: '(92) 99999-0000' });
    expect(body.seo.produtos).toEqual({ 3: { titulo: 'Cuba' } });
    expect(body.tracking).toBeTruthy();
  });

  it('apagar o WhatsApp envia vazio (o servidor remove) e mantém o e-mail', async () => {
    const u = userEvent.setup(); abrir({ contato: { email: 'a@loja.com.br', whatsapp: '5592999990000' } });
    await waitFor(() => expect(campo('whatsapp')).toHaveValue('5592999990000'));
    await u.clear(campo('whatsapp'));
    await u.click(screen.getByTestId('save-marketing'));
    await waitFor(() => expect(api.put.mock.calls[0][1].contato).toEqual({ email: 'a@loja.com.br', whatsapp: '' }));
  });

  it('somente leitura: os campos ficam desabilitados e não há salvar', async () => {
    abrir({ contato: { email: 'a@loja.com.br' } }, 'view');
    await waitFor(() => expect(campo('email')).toHaveValue('a@loja.com.br'));
    expect(campo('email')).toBeDisabled(); expect(campo('whatsapp')).toBeDisabled();
    expect(screen.queryByTestId('save-marketing')).toBeNull();
  });

  it('em inglês usa os textos em inglês', async () => {
    idioma.lang = 'en'; abrir({});
    expect(screen.getByText('Store contact')).toBeInTheDocument();
    expect(screen.getByText('This information is visible to any store visitor, on the “Contact us” page and in the WhatsApp button.')).toBeInTheDocument();
  });
});
