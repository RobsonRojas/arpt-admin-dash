import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '../services/api';
import { ProductCategories, corpoCategoria, emArvore, errosCategoria, formVazio, idsAposMover } from './ProductCategories';

vi.mock('../services/api', () => ({ api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn(), defaults: {} } }));

const c = (id, slug, extra = {}) => ({ id, slug, nome_pt: slug.toUpperCase(), nome_en: `${slug}-en`, parent_id: null, ordem: id, ativa: true, produtos: 0, ...extra });
const LISTA = [c(1, 'moveis'), c(2, 'decoracao'), c(3, 'mesas', { parent_id: 1 }), c(4, 'cadeiras', { parent_id: 1 })];

beforeEach(() => { vi.clearAllMocks(); api.get.mockImplementation(async (url) => ({ data: url.endsWith('/sem-categoria') ? [{ id: 9, nome: 'Tábua', produtor_user_id: 'p1' }] : LISTA })); });
afterEach(cleanup);

describe('regras', () => {
  it('valida slug e nomes e monta o corpo', () => {
    expect(errosCategoria({ ...formVazio(), slug: 'Ok Slug', nome_pt: 'A', nome_en: '' })).toMatchObject({ slug: expect.any(String), nome_pt: expect.any(String), nome_en: expect.any(String) });
    expect(corpoCategoria({ ...formVazio(), slug: ' Moveis ', nome_pt: ' Móveis ', nome_en: 'Furniture', parent_id: '' })).toEqual({ slug: 'moveis', nome_pt: 'Móveis', nome_en: 'Furniture', parent_id: null });
  });
  it('árvore: pais seguidos das filhas', () => { expect(emArvore([LISTA[2], LISTA[0], LISTA[1]]).map((x) => x.id)).toEqual([1, 3, 2]); });
  it('ordem: topo leva as filhas; filha troca só entre irmãs; limites devolvem null', () => {
    expect(idsAposMover(LISTA, LISTA[0], 1)).toEqual([2, 1, 3, 4]);
    expect(idsAposMover(LISTA, LISTA[3], -1)).toEqual([1, 4, 3, 2]);
    expect(idsAposMover(LISTA, LISTA[0], -1)).toBeNull();
    expect(idsAposMover(LISTA, LISTA[2], -1)).toBeNull();
  });
});

describe('tela', () => {
  it('lista com número de produtos e inativa/reativa pelo servidor', async () => {
    api.patch.mockResolvedValue({ data: {} });
    render(<ProductCategories />);
    await screen.findByText('MOVEIS');
    await userEvent.click(screen.getAllByText('Inativar')[0]);
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/admin/product-categories/1', { ativa: false }));
  });
  it('remover categoria em uso avisa que foi inativada', async () => {
    api.delete.mockResolvedValue({ data: { inativada: true, produtos: 3 } });
    render(<ProductCategories />);
    await screen.findByText('MOVEIS');
    await userEvent.click(screen.getAllByText('Remover')[0]);
    expect((await screen.findByTestId('aviso-categoria')).textContent).toMatch(/3 produto\(s\).*inativada/);
  });
  it('subir envia a nova ordem', async () => {
    api.put.mockResolvedValue({ data: { ok: true } });
    render(<ProductCategories />);
    await screen.findByText('MOVEIS');
    await userEvent.click(screen.getByLabelText('Subir DECORACAO'));
    await waitFor(() => expect(api.put).toHaveBeenCalledWith('/admin/product-categories/ordem', { ids: [2, 1, 3, 4] }));
  });
  it('relatório de produtos sem categoria', async () => {
    render(<ProductCategories />);
    await userEvent.click(await screen.findByText('Produtos sem categoria'));
    expect((await screen.findByTestId('total-sem-categoria')).textContent).toMatch(/1 produto/);
    expect(screen.getByText('Tábua')).toBeTruthy();
  });
  it('erro do servidor aparece no formulário', async () => {
    api.post.mockRejectedValue({ response: { data: { message: 'Slug já existe.' } } });
    render(<ProductCategories />);
    await screen.findByText('MOVEIS');
    await userEvent.click(screen.getByText('Nova categoria'));
    await userEvent.type(screen.getByLabelText('Nome (pt)'), 'Móveis');
    await userEvent.type(screen.getByLabelText('Nome (en)'), 'Furniture');
    await userEvent.type(screen.getByLabelText('Endereço (slug)'), 'moveis');
    await userEvent.click(screen.getByText('Salvar'));
    expect(await screen.findByText('Slug já existe.')).toBeTruthy();
  });
});
