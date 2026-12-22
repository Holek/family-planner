import com.android.apksig.ApkSigner;
import com.android.apksig.ApkVerifier;
import java.io.File;
import java.io.FileInputStream;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.cert.X509Certificate;
import java.util.Collections;

/** Signs the app for old and new TVs (signature versions 1 and 2), then checks the result. Used by build.sh: Sign in.apk out.apk */
public class Sign {
    public static void main(String[] a) throws Exception {
        char[] pass = System.getenv("STOREPASS").toCharArray();
        KeyStore ks = KeyStore.getInstance("PKCS12");
        try (FileInputStream in = new FileInputStream(System.getenv("KEYSTORE"))) { ks.load(in, pass); }
        ApkSigner.SignerConfig who = new ApkSigner.SignerConfig.Builder("planner", (PrivateKey) ks.getKey("planner", pass),
            Collections.singletonList((X509Certificate) ks.getCertificate("planner"))).build();
        new ApkSigner.Builder(Collections.singletonList(who)).setInputApk(new File(a[0])).setOutputApk(new File(a[1]))
            .setMinSdkVersion(22).setV1SigningEnabled(true).setV2SigningEnabled(true).setV3SigningEnabled(false).build().sign();
        ApkVerifier.Result r = new ApkVerifier.Builder(new File(a[1])).build().verify();
        if (!r.isVerified()) throw new Exception("The signature is not valid: " + r.getErrors());
        System.out.println("Signature: v1 " + r.isVerifiedUsingV1Scheme() + ", v2 " + r.isVerifiedUsingV2Scheme());
    }
}
