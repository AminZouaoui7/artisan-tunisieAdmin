import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Clock3,
  CreditCard,
  Eye,
  Loader2,
  MailCheck,
  PackageOpen,
  PackageCheck,
  Search,
  Send,
  ShieldCheck,
  Truck,
  X,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  cancelAdminOrder,
  confirmAdminReturn,
  getAdminOrders,
  markAdminDeliveryFailed,
  markAdminOrderPaid,
  shipAdminOrder,
  updateAdminOrderStatus,
  validateAdminOrder,
  type AdminOrderListItem,
} from "../services/adminOrderService";
import {
  formatAdminMoney,
  getOrderCapabilities,
  getOrderMarketLabel,
  isTunisiaCodOrder,
  orderStatusLabels,
  paymentMethodLabels,
  paymentStatusLabels,
  shippingStatusLabels,
} from "../utils/adminCommerce";
import { useBodyScrollLock } from "../hooks/useBodyScrollLock";
import "../styles/OrdersPage.css";

type AdminOrder = AdminOrderListItem;

type ToastKind = "success" | "error" | "info";

type Toast = {
  id: number;
  kind: ToastKind;
  message: string;
};

type ConfirmAction = {
  order: AdminOrder;
  actionName: string;
  title: string;
  message: string;
  confirmLabel: string;
  successMessage: string;
  request: () => Promise<unknown>;
  closeShipping?: boolean;
  danger?: boolean;
};

export default function OrdersPage() {
  const navigate = useNavigate();

  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [shippingStatus, setShippingStatus] = useState("");

  const [shippingModalOrder, setShippingModalOrder] = useState<AdminOrder | null>(null);
  const [shippingProvider, setShippingProvider] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [failureOrder, setFailureOrder] = useState<AdminOrder | null>(null);
  const [failureReason, setFailureReason] = useState("");


  useBodyScrollLock(Boolean(shippingModalOrder || confirmAction || failureOrder));

  const pushToast = useCallback((kind: ToastKind, message: string) => {
    const id = Date.now();

    setToasts((prev) => [...prev, { id, kind, message }]);

    window.setTimeout(() => {
      setToasts((prev) => prev.filter((toast) => toast.id !== id));
    }, 3800);
  }, []);

  const fetchOrders = useCallback(async () => {
    try {
      setLoading(true);

      const data = await getAdminOrders({ status, paymentStatus, shippingStatus, search });

      setOrders(data);
    } catch (error) {
      pushToast("error", error instanceof Error ? error.message : "Erreur chargement commandes.");
    } finally {
      setLoading(false);
    }
  }, [status, paymentStatus, shippingStatus, search, pushToast]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      fetchOrders();
    }, 350);

    return () => window.clearTimeout(timeout);
  }, [fetchOrders]);

  const stats = useMemo(() => {
    return {
      total: orders.length,
      pending: orders.filter((x) => x.status === "Pending").length,
      paid: orders.filter((x) => x.paymentStatus === "Paid").length,
      shipped: orders.filter((x) => x.shippingStatus === "Shipped").length,
    };
  }, [orders]);

  const runAction = async (
    orderId: string,
    actionName: string,
    request: () => Promise<unknown>,
    successMessage: string
  ) => {
    try {
      setActionLoading(`${orderId}-${actionName}`);
      await request();
      pushToast("success", successMessage);
      await fetchOrders();
    } catch (error) {
      pushToast("error", error instanceof Error ? error.message : "Action impossible.");
    } finally {
      setActionLoading(null);
    }
  };

  const askValidateOrder = (order: AdminOrder) => {
    setConfirmAction({
      order,
      actionName: "validate",
      title: "Valider cette commande ?",
      message: isTunisiaCodOrder(order)
        ? "La commande tunisienne sera confirmée sans exiger de paiement préalable."
        : "Le client recevra un email de validation avec les instructions de paiement.",
      confirmLabel: "Valider la commande",
      successMessage: "Commande validée avec succès.",
      request: () => validateAdminOrder(order.id),
    });
  };

  const askMarkAsPaid = (order: AdminOrder) => {
    setConfirmAction({
      order,
      actionName: "paid",
      title: isTunisiaCodOrder(order) ? "Confirmer l’encaissement ?" : "Confirmer le paiement ?",
      message: isTunisiaCodOrder(order)
        ? `Confirme que ${formatAdminMoney(order.totalAmount, order.currency)} ont réellement été encaissés après la livraison.`
        : "Le paiement sera confirmé selon le parcours international historique.",
      confirmLabel: isTunisiaCodOrder(order) ? "Confirmer l’encaissement" : "Confirmer le paiement",
      successMessage: isTunisiaCodOrder(order)
        ? "Encaissement confirmé."
        : "Paiement confirmé et commande mise en préparation.",
      request: () => markAdminOrderPaid(order.id),
    });
  };

  const askCancelOrder = (order: AdminOrder) => {
    setConfirmAction({
      order,
      actionName: "cancel",
      title: "Annuler cette commande ?",
      message: "L’annulation n’est possible qu’avant paiement et avant expédition. Le backend reste l’autorité finale.",
      confirmLabel: "Annuler la commande",
      successMessage: "Commande annulée avec succès.",
      request: () => cancelAdminOrder(order.id),
      danger: true,
    });
  };

  const askPrepareOrder = (order: AdminOrder) => {
    setConfirmAction({
      order,
      actionName: "prepare",
      title: "Mettre la commande en préparation ?",
      message: "La commande tunisienne sera préparée sans encaissement préalable.",
      confirmLabel: "Commencer la préparation",
      successMessage: "Commande mise en préparation.",
      request: () => updateAdminOrderStatus(order.id, { status: "Preparing" }),
    });
  };

  const askDeliverOrder = (order: AdminOrder) => {
    setConfirmAction({
      order,
      actionName: "deliver",
      title: "Confirmer la livraison ?",
      message: "Confirme uniquement après remise effective au client. Le paiement restera non encaissé tant qu’il n’est pas confirmé séparément.",
      confirmLabel: "Confirmer la livraison",
      successMessage: "Livraison confirmée.",
      request: () => updateAdminOrderStatus(order.id, {
        status: "Delivered",
        shippingProvider: order.shippingProvider || "DomesticDelivery",
        trackingNumber: order.trackingNumber ?? null,
      }),
    });
  };

  const askConfirmReturn = (order: AdminOrder) => {
    setConfirmAction({
      order,
      actionName: "return",
      title: "Confirmer le retour physique ?",
      message: "Confirme uniquement si le produit a été physiquement récupéré. Le backend remettra ensuite le produit à disposition.",
      confirmLabel: "Produit récupéré",
      successMessage: "Retour physique confirmé.",
      request: () => confirmAdminReturn(order.id),
      danger: true,
    });
  };

  const openShippingModal = (order: AdminOrder) => {
    setShippingModalOrder(order);
    setShippingProvider(order.shippingProvider ?? (isTunisiaCodOrder(order) ? "DomesticDelivery" : ""));
    setTrackingNumber(order.trackingNumber ?? "");
  };

  const submitShipping = () => {
    if (!shippingModalOrder) return;

    const isCod = isTunisiaCodOrder(shippingModalOrder);
    if (!isCod && (!shippingProvider.trim() || !trackingNumber.trim())) {
      pushToast("error", "Transporteur et numéro de suivi sont obligatoires.");
      return;
    }

    setConfirmAction({
      order: shippingModalOrder,
      actionName: "shipping",
      title: "Confirmer l’expédition ?",
      message: isCod
        ? "Cette commande COD peut être expédiée sans paiement préalable."
        : "Le client recevra un email avec le transporteur et le numéro de suivi.",
      confirmLabel: "Confirmer l’expédition",
      successMessage: "Commande expédiée avec succès.",
      request: () => shipAdminOrder(shippingModalOrder.id, {
        status: "Shipped",
        shippingProvider: shippingProvider.trim() || (isCod ? "DomesticDelivery" : null),
        trackingNumber: trackingNumber.trim() || null,
      }),
      closeShipping: true,
    });
  };

  const executeConfirmedAction = async () => {
    if (!confirmAction) return;

    const action = confirmAction;
    setConfirmAction(null);
    await runAction(action.order.id, action.actionName, action.request, action.successMessage);
    if (action.closeShipping) setShippingModalOrder(null);
  };

  const submitDeliveryFailure = async () => {
    if (!failureOrder || !failureReason.trim()) {
      pushToast("error", "Le motif de l’échec de livraison est obligatoire.");
      return;
    }
    const order = failureOrder;
    await runAction(
      order.id,
      "delivery-failed",
      () => markAdminDeliveryFailed(order.id, failureReason.trim()),
      "Échec de livraison enregistré. Le produit reste indisponible jusqu’au retour physique."
    );
    setFailureOrder(null);
    setFailureReason("");
  };

  const formatDate = (date: string) => {
    return new Intl.DateTimeFormat("fr-FR", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(date));
  };

  const getOrderReference = (order: AdminOrder) => {
    return order.publicReference || order.id;
  };

  return (
    <div className="admin-orders-page">
      <div className="orders-toast-stack">
        {toasts.map((toast) => (
          <div key={toast.id} className={`orders-toast orders-toast-${toast.kind}`}>
            {toast.kind === "success" ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
            <span>{toast.message}</span>
          </div>
        ))}
      </div>

      <section className="orders-hero">
        <div>
          <span className="orders-kicker">
            <ShieldCheck size={16} />
            Administration
          </span>
          <h1>Gestion des commandes</h1>
        </div>

        <button className="orders-refresh-btn" onClick={fetchOrders}>
          {loading ? <Loader2 className="spin" size={18} /> : <PackageCheck size={18} />}
          Actualiser
        </button>
      </section>

      <section className="orders-stats-grid">
        <div className="orders-stat-card">
          <div className="orders-stat-icon">
            <PackageCheck size={22} />
          </div>
          <span>Total commandes</span>
          <strong>{stats.total}</strong>
        </div>

        <div className="orders-stat-card warning">
          <div className="orders-stat-icon">
            <Clock3 size={22} />
          </div>
          <span>En attente</span>
          <strong>{stats.pending}</strong>
        </div>

        <div className="orders-stat-card success">
          <div className="orders-stat-icon">
            <CreditCard size={22} />
          </div>
          <span>Payées</span>
          <strong>{stats.paid}</strong>
        </div>

        <div className="orders-stat-card purple">
          <div className="orders-stat-icon">
            <Truck size={22} />
          </div>
          <span>Expédiées</span>
          <strong>{stats.shipped}</strong>
        </div>
      </section>

      <section className="orders-panel">
        <div className="orders-toolbar">
          <div className="orders-search">
            <Search size={18} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher par client, email, téléphone ou référence..."
            />
          </div>

          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Tous les statuts</option>
            <option value="Pending">En attente</option>
            <option value="Confirmed">Confirmée</option>
            <option value="Validated">Validée</option>
            <option value="Preparing">En préparation</option>
            <option value="Shipped">Expédiée</option>
            <option value="Delivered">Livrée</option>
            <option value="DeliveryFailed">Échec de livraison</option>
            <option value="Cancelled">Annulée</option>
          </select>

          <select value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value)}>
            <option value="">Tous paiements</option>
            <option value="Unpaid">Non payé</option>
            <option value="AwaitingBankTransfer">Virement attendu</option>
            <option value="Paid">Payé</option>
            <option value="Failed">Échec du paiement</option>
            <option value="Refunded">Remboursé</option>
          </select>

          <select value={shippingStatus} onChange={(e) => setShippingStatus(e.target.value)}>
            <option value="">Toutes livraisons</option>
            <option value="NotShipped">Non expédiée</option>
            <option value="Preparing">Préparation</option>
            <option value="Shipped">Expédiée</option>
            <option value="Delivered">Livrée</option>
            <option value="DeliveryFailed">Échec de livraison</option>
            <option value="Returned">Retournée</option>
          </select>
        </div>

        {loading ? (
          <div className="orders-loading">
            <Loader2 className="spin" size={34} />
            <p>Chargement des commandes...</p>
          </div>
        ) : orders.length === 0 ? (
          <div className="orders-empty">
            <PackageCheck size={42} />
            <h3>Aucune commande trouvée</h3>
            <p>Essaie de modifier les filtres ou la recherche.</p>
          </div>
        ) : (
          <div className="orders-table-wrap">
            <table className="orders-table">
              <thead>
                <tr>
                  <th>Commande</th>
                  <th>Client</th>
                  <th>Montant</th>
                  <th>Statut</th>
                  <th>Paiement</th>
                  <th>Livraison</th>
                  <th>Date</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>

              <tbody>
                {orders.map((order) => {
                  const capabilities = getOrderCapabilities(order);
                  return (
                  <tr key={order.id}>
                    <td>
                      <button
                        className="orders-id-btn"
                        onClick={() => navigate(`/orders/${order.id}`)}
                      >
                        {getOrderReference(order)}
                      </button>
                      <span className="orders-sub">{order.itemsCount} article(s)</span>
                    </td>

                    <td>
                      <strong>{order.customerName}</strong>
                      <span className="orders-sub">{order.email}</span>
                      <span className="orders-sub">
                        {order.city}, {order.country}
                      </span>
                      <span className="orders-market">{getOrderMarketLabel(order)}</span>
                    </td>

                    <td>
                      <strong>{formatAdminMoney(order.totalAmount, order.currency)}</strong>
                      <span className="orders-sub">
                        {paymentMethodLabels[order.paymentMethod] ?? order.paymentMethod}
                      </span>
                    </td>

                    <td>
                      <span className={`orders-badge status-${order.status}`}>
                        {orderStatusLabels[order.status] ?? order.status}
                      </span>
                    </td>

                    <td>
                      <span className={`orders-badge payment-${order.paymentStatus}`}>
                        {paymentStatusLabels[order.paymentStatus] ?? order.paymentStatus}
                      </span>
                    </td>

                    <td>
                      <span className={`orders-badge shipping-${order.shippingStatus}`}>
                        {shippingStatusLabels[order.shippingStatus] ?? order.shippingStatus}
                      </span>

                      {order.trackingNumber && (
                        <span className="orders-sub">Suivi : {order.trackingNumber}</span>
                      )}
                    </td>

                    <td>
                      <span>{formatDate(order.createdAt)}</span>
                    </td>

                    <td>
                      <div className="orders-actions">
                        <button
                          title="Voir détails"
                          onClick={() => navigate(`/orders/${order.id}`)}
                          className="icon-action"
                        >
                          <Eye size={16} />
                        </button>

                        {capabilities.canValidate && (
                          <button
                            onClick={() => askValidateOrder(order)}
                            disabled={actionLoading === `${order.id}-validate`}
                            className="icon-action success"
                            title="Valider et envoyer email"
                          >
                            {actionLoading === `${order.id}-validate` ? (
                              <Loader2 className="spin" size={16} />
                            ) : (
                              <MailCheck size={16} />
                            )}
                          </button>
                        )}

                        {capabilities.canPrepare && (
                          <button
                            onClick={() => askPrepareOrder(order)}
                            disabled={actionLoading === `${order.id}-prepare`}
                            className="icon-action success"
                            title="Mettre en préparation"
                          >
                            {actionLoading === `${order.id}-prepare` ? (
                              <Loader2 className="spin" size={16} />
                            ) : (
                              <PackageOpen size={16} />
                            )}
                          </button>
                        )}

                        {capabilities.canMarkPaid && (
                          <button
                            onClick={() => askMarkAsPaid(order)}
                            disabled={actionLoading === `${order.id}-paid`}
                            className="icon-action gold"
                            title={capabilities.isTunisiaCod ? "Confirmer l’encaissement" : "Confirmer le paiement"}
                          >
                            {actionLoading === `${order.id}-paid` ? (
                              <Loader2 className="spin" size={16} />
                            ) : (
                              <Banknote size={16} />
                            )}
                          </button>
                        )}

                        {capabilities.canShip && (
                            <button
                              onClick={() => openShippingModal(order)}
                              className="icon-action purple"
                              title="Expédier"
                            >
                              <Send size={16} />
                            </button>
                          )}

                        {capabilities.canDeliver && (
                          <button
                            onClick={() => askDeliverOrder(order)}
                            disabled={actionLoading === `${order.id}-deliver`}
                            className="icon-action success"
                            title="Confirmer la livraison"
                          >
                            {actionLoading === `${order.id}-deliver` ? <Loader2 className="spin" size={16} /> : <PackageCheck size={16} />}
                          </button>
                        )}

                        {capabilities.canFailDelivery && (
                          <button
                            onClick={() => {
                              setFailureOrder(order);
                              setFailureReason("");
                            }}
                            className="icon-action danger"
                            title="Échec de livraison"
                          >
                            <AlertTriangle size={16} />
                          </button>
                        )}

                        {capabilities.canConfirmReturn && (
                          <button
                            onClick={() => askConfirmReturn(order)}
                            disabled={actionLoading === `${order.id}-return`}
                            className="icon-action danger"
                            title="Confirmer le retour physique"
                          >
                            {actionLoading === `${order.id}-return` ? <Loader2 className="spin" size={16} /> : <PackageOpen size={16} />}
                          </button>
                        )}

                        {capabilities.canCancel && (
                          <button
                            onClick={() => askCancelOrder(order)}
                            disabled={actionLoading === `${order.id}-cancel`}
                            className="icon-action danger"
                            title="Annuler"
                          >
                            {actionLoading === `${order.id}-cancel` ? (
                              <Loader2 className="spin" size={16} />
                            ) : (
                              <XCircle size={16} />
                            )}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {shippingModalOrder && (
        <div className="orders-modal-backdrop admin-modal">
          <div className="orders-modal admin-modal-content">
            <button className="orders-modal-close" onClick={() => setShippingModalOrder(null)}>
              ×
            </button>

            <div className="orders-modal-body admin-modal-body admin-modal-scrollbar">
              <div className="orders-modal-icon">
                <Truck size={26} />
              </div>

              <h2>Expédier la commande</h2>
              <p>
                Commande <strong>{getOrderReference(shippingModalOrder)}</strong> — le client
                {isTunisiaCodOrder(shippingModalOrder)
                  ? " sera livrée gratuitement en Tunisie, avec paiement à la livraison."
                  : " recevra un email avec le transporteur et le numéro de suivi."}
              </p>

              <label>
                Transporteur {isTunisiaCodOrder(shippingModalOrder) ? "(facultatif)" : ""}
                <input
                  value={shippingProvider}
                  onChange={(e) => setShippingProvider(e.target.value)}
                  placeholder="DHL, FedEx, UPS..."
                />
              </label>

              <label>
                Numéro de suivi {isTunisiaCodOrder(shippingModalOrder) ? "(facultatif)" : ""}
                <input
                  value={trackingNumber}
                  onChange={(e) => setTrackingNumber(e.target.value)}
                  placeholder="Ex: 123456789"
                />
              </label>
            </div>

            <div className="orders-modal-actions admin-modal-actions">
              <button className="orders-secondary-btn" onClick={() => setShippingModalOrder(null)}>
                Annuler
              </button>

              <button
                className="orders-primary-btn"
                onClick={submitShipping}
                disabled={actionLoading === `${shippingModalOrder.id}-shipping`}
              >
                {actionLoading === `${shippingModalOrder.id}-shipping` ? (
                  <Loader2 className="spin" size={18} />
                ) : (
                  <Send size={18} />
                )}
                Continuer
              </button>
            </div>
          </div>
        </div>
      )}

      {failureOrder && (
        <div className="orders-modal-backdrop admin-modal">
          <div className="orders-modal admin-modal-content">
            <button className="orders-modal-close" onClick={() => setFailureOrder(null)}>
              <X size={18} />
            </button>
            <div className="orders-modal-body admin-modal-body admin-modal-scrollbar">
              <div className="orders-confirm-icon"><AlertTriangle size={28} /></div>
              <h2>Échec de livraison</h2>
              <p>
                Le produit restera indisponible jusqu’à la confirmation de son retour physique.
              </p>
              <label>
                Motif obligatoire
                <textarea
                  value={failureReason}
                  onChange={(event) => setFailureReason(event.target.value)}
                  placeholder="Ex. Client absent"
                  rows={4}
                />
              </label>
            </div>
            <div className="orders-modal-actions admin-modal-actions">
              <button className="orders-secondary-btn" onClick={() => setFailureOrder(null)}>
                Annuler
              </button>
              <button
                className="orders-primary-btn danger"
                onClick={() => void submitDeliveryFailure()}
                disabled={actionLoading !== null || !failureReason.trim()}
              >
                {actionLoading === `${failureOrder.id}-delivery-failed` ? <Loader2 className="spin" size={18} /> : <AlertTriangle size={18} />}
                Confirmer l’échec
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmAction && (
        <div className="orders-modal-backdrop admin-modal">
          <div
            className={`orders-confirm-modal admin-modal-content ${
              confirmAction.danger ? "danger" : ""
            }`}
          >
            <button className="orders-modal-close" onClick={() => setConfirmAction(null)}>
              <X size={18} />
            </button>

            <div className="orders-modal-body admin-modal-body admin-modal-scrollbar">
              <div className="orders-confirm-icon">
                <AlertTriangle size={28} />
              </div>

              <h2>{confirmAction.title}</h2>

              <p>{confirmAction.message}</p>

              <div className="orders-confirm-summary">
                <span>Commande</span>
                <strong>{getOrderReference(confirmAction.order)}</strong>
              </div>

              <div className="orders-confirm-summary">
                <span>Client</span>
                <strong>{confirmAction.order.customerName}</strong>
              </div>

              <div className="orders-confirm-summary">
                <span>Montant</span>
                <strong>
                  {formatAdminMoney(confirmAction.order.totalAmount, confirmAction.order.currency)}
                </strong>
              </div>
            </div>

            <div className="orders-modal-actions admin-modal-actions">
              <button className="orders-secondary-btn" onClick={() => setConfirmAction(null)}>
                Retour
              </button>

              <button
                className={`orders-primary-btn ${confirmAction.danger ? "danger" : ""}`}
                onClick={executeConfirmedAction}
                disabled={actionLoading !== null}
              >
                {actionLoading ? <Loader2 className="spin" size={18} /> : <CheckCircle2 size={18} />}
                {confirmAction.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
