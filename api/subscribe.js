const Stripe = require('stripe');

module.exports = async (req, res) => {
  // Allow CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const stripe = Stripe(process.env.STRIPE_SECRET_KEY);

  const { paymentMethodId, email, name, phone, plan } = req.body;

  if (!paymentMethodId || !email || plan !== 'pro') {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  try {
    // 1. Create or retrieve customer
    const customers = await stripe.customers.list({ email, limit: 1 });
    let customer;

    if (customers.data.length > 0) {
      customer = customers.data[0];
      // Attach new payment method
      await stripe.paymentMethods.attach(paymentMethodId, { customer: customer.id });
    } else {
      customer = await stripe.customers.create({
        email,
        name,
        phone,
        payment_method: paymentMethodId,
      });
    }

    // 2. Set as default payment method
    await stripe.customers.update(customer.id, {
      invoice_settings: { default_payment_method: paymentMethodId },
    });

    // 3. Create subscription with 7-day trial
    const subscription = await stripe.subscriptions.create({
      customer: customer.id,
      items: [{ price: process.env.STRIPE_PRICE_ID }],
      trial_period_days: 7,
      expand: ['latest_invoice.payment_intent'],
    });

    return res.status(200).json({
      success: true,
      subscriptionId: subscription.id,
      status: subscription.status,
    });

  } catch (err) {
    console.error('Stripe error:', err.message);
    return res.status(400).json({ error: err.message });
  }
};
