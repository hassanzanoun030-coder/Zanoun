/**
 * REST API لنظام المحاسبة — يُحمّل على المسار /api/accounting
 * حماية اختيارية: ضع ACCOUNTING_API_SECRET في البيئة وأرسل Authorization: Bearer <السر>
 */
import { Router } from 'express';
import * as svc from './service.js';
import { resolveServerSession } from '../src/server/clientSessions.js';
function accountingApiGuard(req, res, next) {
    if (resolveServerSession(req.headers.authorization))
        return next();
    const sec = process.env.ACCOUNTING_API_SECRET;
    if (!sec) {
        if (!resolveServerSession(req.headers.authorization)) {
            return res.status(401).json({ error: 'غير مصرح', en: 'Unauthorized' });
        }
        return next();
    }
    const h = req.headers.authorization;
    if (!h || h !== `Bearer ${sec}`) {
        return res.status(401).json({ error: 'غير مصرح', en: 'Unauthorized' });
    }
    next();
}
function sendErr(res, e) {
    const msg = e instanceof Error ? e.message : String(e);
    res.status(400).json({ error: msg });
}
export function createAccountingRouter(dataRoot) {
    const r = Router();
    r.use(accountingApiGuard);
    r.get('/meta', (_req, res) => {
        try {
            res.json(svc.getAccountingMeta(dataRoot));
        }
        catch (e) {
            sendErr(res, e);
        }
    });
    r.get('/accounts', (_req, res) => {
        try {
            res.json({ accounts: svc.listAccounts(dataRoot) });
        }
        catch (e) {
            sendErr(res, e);
        }
    });
    r.post('/accounts', async (req, res) => {
        try {
            const acc = await svc.createAccount(dataRoot, req.body);
            res.status(201).json(acc);
        }
        catch (e) {
            sendErr(res, e);
        }
    });
    r.patch('/accounts/:id', async (req, res) => {
        try {
            res.json(await svc.updateAccount(dataRoot, req.params.id, req.body));
        }
        catch (e) {
            sendErr(res, e);
        }
    });
    r.delete('/accounts/:id', async (req, res) => {
        try {
            res.json(await svc.deleteAccount(dataRoot, req.params.id));
        }
        catch (e) {
            sendErr(res, e);
        }
    });
    r.get('/journals', (req, res) => {
        try {
            const { status, from, to } = req.query;
            res.json({
                journals: svc.listJournals(dataRoot, {
                    status: status,
                    from: from,
                    to: to,
                }),
            });
        }
        catch (e) {
            sendErr(res, e);
        }
    });
    r.post('/journals', async (req, res) => {
        try {
            const j = await svc.createJournal(dataRoot, req.body);
            res.status(201).json(j);
        }
        catch (e) {
            sendErr(res, e);
        }
    });
    r.patch('/journals/:id', async (req, res) => {
        try {
            res.json(await svc.updateJournal(dataRoot, req.params.id, req.body));
        }
        catch (e) {
            sendErr(res, e);
        }
    });
    r.delete('/journals/:id', async (req, res) => {
        try {
            res.json(await svc.deleteJournal(dataRoot, req.params.id));
        }
        catch (e) {
            sendErr(res, e);
        }
    });
    r.post('/journals/:id/post', async (req, res) => {
        try {
            res.json(await svc.postJournal(dataRoot, req.params.id));
        }
        catch (e) {
            sendErr(res, e);
        }
    });
    r.get('/ledger/:accountId', (req, res) => {
        try {
            const { from, to } = req.query;
            res.json(svc.getLedger(dataRoot, req.params.accountId, { from: from, to: to }));
        }
        catch (e) {
            sendErr(res, e);
        }
    });
    r.get('/trial-balance', (req, res) => {
        try {
            const date = req.query.date || new Date().toISOString().slice(0, 10);
            const mode = req.query.mode || 'before_close';
            res.json(svc.getTrialBalance(dataRoot, date, mode));
        }
        catch (e) {
            sendErr(res, e);
        }
    });
    r.get('/reports/income-statement', (req, res) => {
        try {
            const from = req.query.from;
            const to = req.query.to;
            if (!from || !to)
                return res.status(400).json({ error: 'from و to مطلوبان' });
            res.json(svc.getIncomeStatement(dataRoot, from, to));
        }
        catch (e) {
            sendErr(res, e);
        }
    });
    r.get('/reports/balance-sheet', (req, res) => {
        try {
            const asOf = req.query.asOf || new Date().toISOString().slice(0, 10);
            res.json(svc.getBalanceSheet(dataRoot, asOf));
        }
        catch (e) {
            sendErr(res, e);
        }
    });
    r.post('/journals/from-production', async (req, res) => {
        try {
            const j = await svc.createProductionJournalDraft(dataRoot, req.body);
            res.status(201).json(j);
        }
        catch (e) {
            sendErr(res, e);
        }
    });
    r.post('/settings/vat-rate', async (req, res) => {
        try {
            const rate = Number(req.body?.rate);
            if (!Number.isFinite(rate))
                return res.status(400).json({ error: 'rate غير صالح' });
            res.json(await svc.setDefaultVatRate(dataRoot, rate));
        }
        catch (e) {
            sendErr(res, e);
        }
    });
    return r;
}
