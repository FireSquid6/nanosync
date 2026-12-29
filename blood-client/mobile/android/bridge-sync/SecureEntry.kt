package dev.blood.mobile

import android.app.AlertDialog
import android.content.Context
import android.graphics.Rect
import android.os.Build
import android.text.InputFilter
import android.text.InputType
import android.text.method.PasswordTransformationMethod
import android.util.AttributeSet
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.ExtractedTextRequest
import android.view.inputmethod.InputConnection
import android.view.inputmethod.InputConnectionWrapper
import android.view.inputmethod.InputMethodManager
import android.widget.EditText

internal enum class EntryKind(val label: String, val limit: Int) {
    PASSWORD("Enrollment password", 1024), RECOVERY("Recovery display", 70);

    fun accepts(code: Int) = code in 0x20..0x7e
}

private const val SUBMIT_ENTRY = "Submit native input"
private const val FIELD_LABEL = "Secure entry"

internal class SecureEntry(
    activity: BridgeActivity,
    private val kind: EntryKind,
    private val completed: (ByteArray?) -> Unit,
) {
    private val field = activity.layoutInflater.inflate(R.layout.secure_input, null) as PasswordField
    private val dialog = AlertDialog.Builder(activity)
        .setTitle(kind.label).setView(field)
        .setPositiveButton(SUBMIT_ENTRY, null).setNegativeButton("Cancel") { _, _ -> dismiss() }
        .create()

    fun show() {
        field.contentDescription = FIELD_LABEL
        field.filters = arrayOf(InputFilter.LengthFilter(kind.limit))
        dialog.setOnDismissListener {
            clear()
            completed(null)
        }
        val window = checkNotNull(dialog.window)
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN)
        dialog.show()
        val button = dialog.getButton(AlertDialog.BUTTON_POSITIVE)
        button.filterTouchesWhenObscured = true
        button.setOnClickListener { submit() }
    }

    fun dismiss() {
        clear()
        dialog.dismiss()
    }

    private fun clear() {
        field.text.clear()
        // An added dialog can immediately refocus its only EditText after clearFocus().
        field.isFocusable = false
        field.clearFocus()
        field.context.getSystemService(InputMethodManager::class.java)
            ?.hideSoftInputFromWindow(field.windowToken, 0)
    }

    private fun submit() {
        val input = if (bounds(field) != null) readField() else null
        dialog.setOnDismissListener(null)
        dismiss()
        if (dialog.isShowing || field.isAttachedToWindow || field.hasFocus() || field.text.isNotEmpty()) {
            input?.fill(0)
            completed(null)
        } else {
            completed(input)
        }
    }

    private fun readField(): ByteArray? {
        val text = field.text
        if (text.length !in 1..kind.limit) return null
        if (text.any { !kind.accepts(it.code) }) return null
        return ByteArray(text.length) { text[it].code.toByte() }
    }

    private fun bounds(view: View): Rect? {
        val decor = dialog.window?.decorView ?: return null
        if (!dialog.isShowing || !decor.hasWindowFocus() || !view.isShown) return null
        val visible = Rect()
        if (!view.getLocalVisibleRect(visible) || visible.isEmpty) return null
        val location = IntArray(2).also(view::getLocationOnScreen)
        // The local visible rect is in content coordinates, including the password field's scroll.
        visible.offset(location[0] - view.scrollX, location[1] - view.scrollY)
        decor.getLocationOnScreen(location)
        val window = Rect(location[0], location[1], location[0] + decor.width, location[1] + decor.height)
        return visible.takeIf(window::contains)
    }

    internal fun submitBounds(): Rect? = bounds(dialog.getButton(AlertDialog.BUTTON_POSITIVE))

    // Only the instrumentation consumes the private transport, and only the field receives it.
    internal fun fillField(input: ByteArray) {
        check(bounds(field) != null && field.text.isEmpty())
        check(input.size in 1..kind.limit && input.all { kind.accepts(it.toInt()) })
        for (byte in input) field.text.append(byte.toInt().toChar())
        check(field.text.length == input.size)
        val node = field.createAccessibilityNodeInfo()
        check(node.text == null && node.contentDescription == FIELD_LABEL)
        val masked = field.transformationMethod.getTransformation(field.text, field)
        check(masked.length == input.size && masked.all { it == '•' })
    }
}

internal class PasswordField(context: Context, attrs: AttributeSet) : EditText(context, attrs) {
    init {
        isSaveFromParentEnabled = false
        if (Build.VERSION.SDK_INT >= 34) isAutoHandwritingEnabled = false
        transformationMethod = object : PasswordTransformationMethod() {
            override fun getTransformation(source: CharSequence, view: View): CharSequence =
                object : CharSequence {
                    override val length get() = source.length
                    override fun get(index: Int): Char = '•'
                    override fun subSequence(startIndex: Int, endIndex: Int) = "•".repeat(endIndex - startIndex)
                    override fun toString() = "•".repeat(length)
                }
        }
    }

    override fun isSuggestionsEnabled() = false
    override fun onTextContextMenuItem(id: Int) = false
    override fun onPopulateAccessibilityEvent(event: AccessibilityEvent) = Unit

    override fun sendAccessibilityEventUnchecked(event: AccessibilityEvent) {
        if (event.eventType != AccessibilityEvent.TYPE_VIEW_FOCUSED &&
            event.eventType != AccessibilityEvent.TYPE_VIEW_ACCESSIBILITY_FOCUSED &&
            event.eventType != AccessibilityEvent.TYPE_VIEW_ACCESSIBILITY_FOCUS_CLEARED) return
        event.text.clear()
        event.beforeText = null
        super.sendAccessibilityEventUnchecked(event)
    }

    override fun onInitializeAccessibilityNodeInfo(info: AccessibilityNodeInfo) {
        super.onInitializeAccessibilityNodeInfo(info)
        info.text = null
        info.setTextSelection(-1, -1)
        info.isPassword = true
    }

    protected override fun onSelectionChanged(start: Int, end: Int) {
        if (start >= 0 && end >= 0 && start != end) {
            setSelection(end)
        } else {
            super.onSelectionChanged(start, end)
        }
    }

    override fun onCreateInputConnection(outAttrs: EditorInfo): InputConnection? {
        val connection = super.onCreateInputConnection(outAttrs) ?: return null
        check(outAttrs.inputType and InputType.TYPE_MASK_VARIATION == InputType.TYPE_TEXT_VARIATION_PASSWORD)
        outAttrs.setInitialSurroundingText("")
        return object : InputConnectionWrapper(connection, false) {
            override fun getTextBeforeCursor(length: Int, flags: Int) = ""
            override fun getTextAfterCursor(length: Int, flags: Int) = ""
            override fun getSelectedText(flags: Int) = null
            override fun getSurroundingText(beforeLength: Int, afterLength: Int, flags: Int) = null
            override fun getExtractedText(request: ExtractedTextRequest?, flags: Int) = null
            override fun requestCursorUpdates(cursorUpdateMode: Int) = false
            override fun requestCursorUpdates(cursorUpdateMode: Int, cursorUpdateFilter: Int) = false
            override fun performContextMenuAction(id: Int) = false
        }
    }
}
