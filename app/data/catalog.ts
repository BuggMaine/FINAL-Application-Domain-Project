export interface Product {
  id: string;
  title: string;
  author: string;
  price: number;
  description: string;
  coverImage: string;
}

export const catalogDatabase: Product[] = [
  {
    id: '1126AZ0486',
    title: 'ALANDAL HC',
    author: 'J Philip Ignacio & Alex Nino',
    price: 29.99,
    description: 'Las Islas Filipinas 1774...',
    coverImage: 'https://media.lunardistribution.com/images/covers/large/1126AZ0486.jpg',
  },
  {
    id: '1126IM0450',
    title: 'WALKING DEAD DELUXE #152',
    author: 'Robert Kirkman',
    price: 3.99,
    description: 'United in fear...',
    coverImage: 'https://media.lunardistribution.com/images/covers/large/1126IM0450.jpg',
  },
];