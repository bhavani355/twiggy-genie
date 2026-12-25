import { Order } from "../order.model.js";
import type { OrderStatus } from "../order.model.js";
import { CartError } from "./cart.service.js";

const stages: {
  status: OrderStatus;
  seconds: number;
}[] = [
  { status: "PLACED", seconds: 0 },
  { status: "ACCEPTED", seconds: 15 },
  { status: "PREPARING", seconds: 30 },
  { status: "OUT_FOR_DELIVERY", seconds: 60 },
  { status: "DELIVERED", seconds: 120 }
];

// Update order based on elapsed time
export async function updateOrderStatus(
  userId: string,
  orderId: string
) {
  const order = await Order.findOne({
    userId,
    orderId
  });

  if (!order) {
    throw new CartError(404, "Order not found");
  }

  if (
    order.status === "CANCELLED" ||
    order.status === "DELIVERED"
  ) {
    return order;
  }

  const elapsedSeconds =
    (Date.now() - order.createdAt.getTime()) / 1000;

  const currentIndex = stages.findIndex(
    stage => stage.status === order.status
  );

  if (currentIndex < 0) {
    throw new CartError(409, "Invalid order status");
  }

  const pendingStages = stages
    .slice(currentIndex + 1)
    .filter(stage => elapsedSeconds >= stage.seconds);

  if (pendingStages.length === 0) {
    return order;
  }

  const latestStage =
    pendingStages[pendingStages.length - 1];

  const historyEntries = pendingStages.map(stage => ({
    status: stage.status,
    timestamp: new Date(
      order.createdAt.getTime() + stage.seconds * 1000
    )
  }));

  const updated = await Order.findOneAndUpdate(
    {
      _id: order._id,
      userId,
      status: order.status
    },
    {
      $set: {
        status: latestStage.status,
        ...(latestStage.status === "DELIVERED"
          ? {
              deliveredAt: new Date(
                order.createdAt.getTime() + 120000
              )
            }
          : {})
      },
      $push: {
        statusHistory: {
          $each: historyEntries
        }
      },
      $inc: {
        __v: 1
      }
    },
    { new: true }
  );

  if (!updated) {
    const latest = await Order.findOne({
      userId,
      orderId
    });

    if (!latest) {
      throw new CartError(404, "Order not found");
    }

    return latest;
  }

  return updated;
}

// Track an individual order
export async function trackOrder(
  userId: string,
  orderId: string
) {
  const order = await updateOrderStatus(
    userId,
    orderId
  );

  const completed =
    order.status === "DELIVERED" ||
    order.status === "CANCELLED";

  const remainingSeconds = completed
    ? 0
    : Math.max(
        0,
        Math.ceil(
          (
            order.createdAt.getTime() +
            120000 -
            Date.now()
          ) / 1000
        )
      );

  return {
    success: true,
    orderId: order.orderId,
    restaurantName: order.restaurantName,
    items: order.items,
    totalPrice: order.totalPrice,
    status: order.status,
    statusHistory: order.statusHistory,
    deliveryAddress: order.deliveryAddress,
    etaMinutes: order.etaMinutes,
    simulatedRemainingSeconds: remainingSeconds,
    createdAt: order.createdAt,
    deliveredAt: order.deliveredAt,
    cancelledAt: order.cancelledAt
  };
}

// Cancel an eligible order
export async function cancelOrder(
  userId: string,
  orderId: string,
  reason: string = "Cancelled by user"
) {
  const order = await updateOrderStatus(
    userId,
    orderId
  );

  if (
    order.status !== "PLACED" &&
    order.status !== "ACCEPTED"
  ) {
    throw new CartError(
      409,
      `Cannot cancel an order in ${order.status} status`
    );
  }

  const now = new Date();

  const cancelled = await Order.findOneAndUpdate(
    {
      userId,
      orderId,
      status: {
        $in: ["PLACED", "ACCEPTED"]
      },
      createdAt: {
        $gt: new Date(now.getTime() - 30000)
      }
    },
    {
      $set: {
        status: "CANCELLED",
        cancellationReason: reason.trim().slice(0, 300),
        cancelledAt: now
      },
      $push: {
        statusHistory: {
          status: "CANCELLED",
          timestamp: now
        }
      },
      $inc: {
        __v: 1
      }
    },
    { new: true }
  );

  if (!cancelled) {
    throw new CartError(
      409,
      "Order is no longer eligible for cancellation"
    );
  }

  return {
    success: true,
    message: "Order cancelled successfully",
    orderId: cancelled.orderId,
    status: cancelled.status,
    cancellationReason: cancelled.cancellationReason,
    cancelledAt: cancelled.cancelledAt
  };
}

// Get user's order history
export async function getOrderHistory(
  userId: string
) {
  const orders = await Order.find({
    userId
  })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  const history = await Promise.all(
    orders.map(order =>
      trackOrder(userId, order.orderId)
    )
  );

  return {
    success: true,
    totalOrders: history.length,
    orders: history
  };
}

// Automatic background simulator
let simulatorRunning = false;

let simulatorTimer:
  ReturnType<typeof setInterval> | undefined;

export function startOrderSimulator() {
  if (simulatorTimer) {
    return;
  }

  simulatorTimer = setInterval(async () => {
    if (simulatorRunning) {
      return;
    }

    simulatorRunning = true;

    try {
      const activeOrders = Order.find({
        status: {
          $in: [
            "PLACED",
            "ACCEPTED",
            "PREPARING",
            "OUT_FOR_DELIVERY"
          ]
        }
      })
        .select("userId orderId")
        .cursor();

      for await (const order of activeOrders) {
        try {
          await updateOrderStatus(
            order.userId.toString(),
            order.orderId
          );
        } catch {
          console.error(
            "Unable to update order status",
            order.orderId
          );
        }
      }
    } catch {
      console.error("Order simulator failed");
    } finally {
      simulatorRunning = false;
    }
  }, 5000);

  simulatorTimer.unref();

  console.log("Order simulator started successfully");
}