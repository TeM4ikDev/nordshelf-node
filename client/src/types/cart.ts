export interface ICartItem {
    productId: number;
    slug: string;
    name: string;
    priceMinor: number;
    currency: string;
    quantity: number;
    image: string | null;
}

export interface ICartProduct {
    productId: number;
    slug: string;
    name: string;
    priceMinor: number;
    currency: string;
    image: string | null;
}
