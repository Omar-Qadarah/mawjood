import { useNavigation } from 'react-router';
import './directoryMotion.css';

export default function DirectoryMotion() {
    const destination = useNavigation().location?.pathname;
    return <div className="directory-scene" data-destination={destination} aria-hidden="true">
        <div className="directory-art">
            <i className="directory-foliage" />
            <i className="directory-shade" />
            <i className="directory-lamp" data-side="left" />
            <i className="directory-lamp" />
            <i className="directory-lamp" data-side="right" />
            <i className="directory-capsule" />
        </div>
    </div>;
}
