import CatalogFrame from './CatalogFrame';
import { Favorite } from './Favorites';
import CardMedia from './CardMedia';

export default function MedicineCardBase({ inventory = false, featured, media, favorite, priority, children }) {
    const card = inventory ? 'pharmacy-inventory-card' : 'directory-card';
    const heart = inventory && <Favorite {...favorite} />;
    const Frame = inventory && !featured ? CatalogFrame : 'article';
    return <Frame className={card} data-featured={featured || undefined}>
        {!featured && heart}
        {inventory ? media : <CardMedia priority={priority} favorite={favorite}>{media}</CardMedia>}
        <div className={card + '-body'}>
            {featured && heart}
            {children}
        </div>
    </Frame>;
}
