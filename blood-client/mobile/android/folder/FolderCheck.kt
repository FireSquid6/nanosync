package dev.blood.mobile.folder

import android.app.Activity
import android.app.Instrumentation
import android.os.Bundle
import android.os.ParcelFileDescriptor
import android.os.Process
import android.system.Os
import android.system.OsConstants.*
import dev.blood.mobile.synccrypto.SyncCrypto
import java.nio.file.Files
import java.nio.file.Path

class FolderCheck : Instrumentation() {
    private external fun openHome(parent: Int, create: Boolean): Int
    private external fun issue(anchor: Int): ByteArray?
    private external fun bind(anchor: Int, handle: ByteArray): Boolean
    private external fun binding(anchor: Int): ByteArray?
    private external fun scan(anchor: Int, crypto: Class<*>, handle: ByteArray, exerciseTrap: Boolean): Int

    private var phase = "invalid"
    private var point = "launch"

    override fun onCreate(arguments: Bundle?) {
        super.onCreate(arguments)
        val requested = arguments?.getString("phase")
        if (requested == "register" || requested == "reopen") phase = requested
        start()
    }

    override fun onStart() {
        val (status, report) = try {
            check(phase != "invalid")
            System.loadLibrary("folder_jni")
            point = "anchor"
            val parent = targetContext.noBackupFilesDir
            val home = parent.toPath().resolve("folder-proof")
            val checks = openAnchor(parent.path).use { anchor ->
                if (phase == "register") register(anchor.fd, home)
                else reopen(anchor.fd, home)
            }
            Activity.RESULT_OK to "PASS $phase pid=${Process.myPid()} $checks"
        } catch (_: Throwable) {
            Activity.RESULT_CANCELED to "FAIL $phase check=$point"
        }
        finish(status, Bundle().apply { putString("stream", "\n$report\n") })
    }

    private fun openAnchor(platformDirectory: String): ParcelFileDescriptor {
        val raw = Os.open(platformDirectory, O_RDONLY or O_NONBLOCK or O_NOFOLLOW or O_CLOEXEC, 0)
        try {
            ParcelFileDescriptor.dup(raw).use { parent ->
                val anchor = openHome(parent.fd, phase == "register")
                check(anchor >= 0)
                return ParcelFileDescriptor.adoptFd(anchor)
            }
        } finally {
            Os.close(raw)
        }
    }

    private fun register(anchor: Int, home: Path): String {
        point = "preexisting-root"
        val root = home.resolve("replica-proof")
        val sentinel = Files.write(Files.createDirectory(root).resolve("keep"), "keep".toByteArray())
        check(issue(anchor) == null && Files.readAllBytes(sentinel).decodeToString() == "keep")
        Files.delete(sentinel)
        Files.delete(root)

        point = "no-binding"
        check(binding(anchor) == null)
        point = "issue"
        val handle = checkNotNull(issue(anchor))
        point = "duplicate"
        check(issue(anchor) == null)
        seed(root)
        point = "registered-scan"
        check(scan(anchor, handle) == VERIFIED)
        point = "persist-consumer"
        check(bind(anchor, handle))
        return "checks=preexisting,duplicate,exact-scan,bound"
    }

    private fun reopen(anchor: Int, home: Path): String {
        point = "private-reopen"
        val handle = checkNotNull(binding(anchor))
        check(scan(anchor, handle) == VERIFIED)
        point = "wrong-handle"
        val wrong = handle.copyOf().apply { this[0] = (this[0].toInt() xor 1).toByte() }
        check(scan(anchor, wrong) == WRONG_HANDLE)
        check(scan(anchor, byteArrayOf()) == WRONG_HANDLE)
        check(!bind(anchor, wrong) && !bind(anchor, handle))

        val root = home.resolve("replica-proof")
        entryNegatives(anchor, handle, root, home)
        rootNegatives(anchor, handle, root, home)
        point = "trap-fd"
        check(scan(anchor, SyncCrypto::class.java, handle, true) == TRAP_CLOSED)
        check(scan(anchor, handle) == VERIFIED)
        return "checks=exact-scan,wrong-handle,entry-link,non-nfc,wrong-bytes,missing-root,replaced-root,root-link,trap-fd,restored"
    }

    private fun entryNegatives(anchor: Int, handle: ByteArray, root: Path, home: Path) {
        point = "entry-link"
        val outside = Files.write(home.resolve("outside"), "outside".toByteArray())
        val link = Files.createSymbolicLink(root.resolve("docs/escape"), outside)
        check(scan(anchor, handle) == UNSAFE_ENTRY)
        Files.delete(link)
        check(Files.readAllBytes(outside).decodeToString() == "outside")
        point = "non-nfc"
        val decomposed = Files.write(root.resolve("docs/De\u0301mo.txt"), "noncanonical".toByteArray())
        check(scan(anchor, handle) == UNSAFE_ENTRY)
        Files.delete(decomposed)
        point = "wrong-bytes"
        val file = root.resolve("docs/Étage.txt")
        Files.write(file, ("X" + CONTENT.drop(1)).toByteArray())
        check(scan(anchor, handle) == FAILED)
        Files.write(file, CONTENT.toByteArray())
    }

    private fun rootNegatives(anchor: Int, handle: ByteArray, root: Path, home: Path) {
        point = "missing-root"
        val saved = Files.move(root, home.resolve("saved"))
        check(scan(anchor, handle) == STALE_ROOT)
        point = "replaced-root"
        Files.createDirectory(root)
        Os.chmod(root.toString(), S_IRWXU) // Mode checks cannot explain the refusal.
        seed(root)
        check(scan(anchor, handle) == STALE_ROOT)
        Files.move(root, home.resolve("replacement"))
        point = "root-link"
        Files.createSymbolicLink(root, saved)
        check(scan(anchor, handle) == STALE_ROOT)
        Files.delete(root)
        Files.move(saved, root)
    }

    private fun scan(anchor: Int, handle: ByteArray) = scan(anchor, SyncCrypto::class.java, handle, false)

    private fun seed(root: Path) {
        val docs = Files.createDirectory(root.resolve("docs"))
        Files.write(docs.resolve("Étage.txt"), CONTENT.toByteArray())
        Files.write(root.resolve("ignored.txt"), "not inventoried".toByteArray())
    }

    private companion object {
        const val CONTENT = "portable chunk vector"
        const val UNSAFE_ENTRY = 1
        const val FAILED = 3
        const val VERIFIED = 4
        const val WRONG_HANDLE = 5
        const val STALE_ROOT = 6
        const val TRAP_CLOSED = 7
    }
}
